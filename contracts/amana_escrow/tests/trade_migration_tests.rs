//! Issue #696 — migrating trades stored before the `TradeData` envelope.
//!
//! Early contract versions stored `DataKey::Trade(id)` as a bare `TradeV0`
//! struct. Current code reads only the `TradeData` envelope, so those records
//! must go through `migrate_trade()` before they can be used.
extern crate std;

use amana_escrow::{
    DataKey, EscrowContract, EscrowContractClient, TradeData, TradeStatus, TradeV0,
};
use soroban_sdk::{
    Address, Env, IntoVal, String,
    testutils::{Address as _, EnvTestConfig, Ledger, MockAuth, MockAuthInvoke},
    token,
};

const AMOUNT: i128 = 10_000;
const NOW: u64 = 1_700_000_000;

struct H {
    env: Env,
    escrow: Address,
    token: Address,
    admin: Address,
    buyer: Address,
    seller: Address,
    guardian: Address,
}

impl H {
    fn new() -> Self {
        // No snapshots: these tests write a retired layout, which must not be
        // recorded as a reference for the current one.
        let env = Env::new_with_config(EnvTestConfig {
            capture_snapshot_at_drop: false,
        });
        env.mock_all_auths();
        env.ledger().with_mut(|l| l.timestamp = NOW);
        let admin = Address::generate(&env);
        let token = env
            .register_stellar_asset_contract_v2(admin.clone())
            .address();
        let h = H {
            escrow: env.register(EscrowContract, ()),
            buyer: Address::generate(&env),
            seller: Address::generate(&env),
            guardian: Address::generate(&env),
            env,
            token,
            admin,
        };
        token::StellarAssetClient::new(&h.env, &h.token).mint(&h.buyer, &AMOUNT);
        h.c()
            .initialize(&h.admin, &h.token, &h.admin, &100u32, &h.token);
        h.c().add_guardian(&h.guardian);
        h
    }

    fn c(&self) -> EscrowContractClient<'_> {
        EscrowContractClient::new(&self.env, &self.escrow)
    }

    fn balance(&self, who: &Address) -> i128 {
        token::Client::new(&self.env, &self.token).balance(who)
    }

    fn created(&self) -> u64 {
        self.c().create_trade(
            &self.buyer,
            &self.seller,
            &AMOUNT,
            &5000u32,
            &5000u32,
            &Some(NOW + 1_000),
        )
    }

    fn funded(&self) -> u64 {
        let id = self.created();
        self.c().deposit(&id);
        id
    }

    /// Rewrite a trade as the bare struct that old contract versions stored.
    fn make_legacy(&self, id: u64, edit: impl FnOnce(&mut TradeV0)) -> TradeV0 {
        let mut trade = self.c().get_trade(&id);
        edit(&mut trade);
        self.env.as_contract(&self.escrow, || {
            self.env
                .storage()
                .persistent()
                .set(&DataKey::Trade(id), &trade);
        });
        trade
    }

    fn stored_envelope(&self, id: u64) -> TradeV0 {
        self.env.as_contract(&self.escrow, || {
            let TradeData::V0(t) = self
                .env
                .storage()
                .persistent()
                .get(&DataKey::Trade(id))
                .unwrap();
            t
        })
    }

    fn stored_bare(&self, id: u64) -> TradeV0 {
        self.env.as_contract(&self.escrow, || {
            self.env
                .storage()
                .persistent()
                .get(&DataKey::Trade(id))
                .unwrap()
        })
    }
}

#[test]
fn legacy_trade_is_unreadable_until_migrated() {
    let h = H::new();
    let id = h.funded();
    let before = h.make_legacy(id, |_| {});
    assert!(h.c().try_get_trade(&id).is_err());

    assert!(h.c().migrate_trade(&id));

    assert_eq!(h.c().get_trade(&id), before);
    assert_eq!(h.stored_envelope(id), before);
}

#[test]
fn migration_preserves_every_status_and_moves_no_funds() {
    let h = H::new();
    let id = h.funded();
    let escrowed = h.balance(&h.escrow);
    for status in [
        TradeStatus::Created,
        TradeStatus::Funded,
        TradeStatus::Delivered,
        TradeStatus::Completed,
        TradeStatus::Disputed,
        TradeStatus::Cancelled,
    ] {
        let before = h.make_legacy(id, |t| t.status = status.clone());
        assert!(h.c().migrate_trade(&id));
        assert_eq!(h.c().get_trade(&id), before);
    }
    assert_eq!(h.balance(&h.escrow), escrowed);
    assert_eq!(h.c().get_accrued_fees(), 0);
}

#[test]
fn repeated_migration_is_a_no_op() {
    let h = H::new();
    let id = h.funded();
    h.make_legacy(id, |_| {});
    let events_before = h.c().get_trade_history(&id).len();

    assert!(h.c().migrate_trade(&id));
    let migrated = h.c().get_trade(&id);
    assert!(!h.c().migrate_trade(&id));

    assert_eq!(h.c().get_trade(&id), migrated);
    let history = h.c().get_trade_history(&id);
    assert_eq!(history.len(), events_before + 1);
    assert_eq!(
        history.last().unwrap().event_type,
        String::from_str(&h.env, "migrated")
    );
}

#[test]
fn current_layout_trade_is_left_alone() {
    let h = H::new();
    let id = h.funded();
    let before = h.c().get_trade(&id);
    let events = h.c().get_trade_history(&id).len();
    assert!(!h.c().migrate_trade(&id));
    assert_eq!(h.c().get_trade(&id), before);
    assert_eq!(h.c().get_trade_history(&id).len(), events);
}

#[test]
fn only_the_admin_can_migrate() {
    let h = H::new();
    let id = h.funded();
    let before = h.make_legacy(id, |_| {});
    for signer in [&h.buyer, &h.seller, &h.guardian] {
        h.env.mock_auths(&[MockAuth {
            address: signer,
            invoke: &MockAuthInvoke {
                contract: &h.escrow,
                fn_name: "migrate_trade",
                args: (id,).into_val(&h.env),
                sub_invokes: &[],
            },
        }]);
        assert!(h.c().try_migrate_trade(&id).is_err());
    }
    assert_eq!(h.stored_bare(id), before);
}

#[test]
fn unknown_trade_is_rejected() {
    let h = H::new();
    assert!(h.c().try_migrate_trade(&999u64).is_err());
}

#[test]
fn corrupt_legacy_records_are_rejected_and_untouched() {
    let edits: [fn(&mut TradeV0); 5] = [
        |t| t.trade_id += 1,
        |t| t.amount = 0,
        |t| t.amount = -1,
        |t| t.buyer_loss_bps = 5_001,
        |t| t.buyer_loss_bps = u32::MAX,
    ];
    for edit in edits {
        let h = H::new();
        let id = h.funded();
        let before = h.make_legacy(id, edit);
        assert!(h.c().try_migrate_trade(&id).is_err());
        assert_eq!(h.stored_bare(id), before);
    }
}

#[test]
fn unrecognized_layouts_are_rejected() {
    let h = H::new();
    let id = h.created();
    h.env.as_contract(&h.escrow, || {
        h.env
            .storage()
            .persistent()
            .set(&DataKey::Trade(id), &7u32);
    });
    assert!(h.c().try_migrate_trade(&id).is_err());
}

#[test]
fn migration_works_while_paused() {
    let h = H::new();
    let id = h.funded();
    h.make_legacy(id, |_| {});
    h.c().pause(&h.guardian);
    assert!(h.c().migrate_trade(&id));
}

#[test]
fn migrated_trade_settles_with_value_conserved() {
    let h = H::new();
    let id = h.funded();
    h.make_legacy(id, |_| {});
    h.c().migrate_trade(&id);

    h.c().confirm_delivery(&id);
    h.c().release_funds(&id, &h.buyer);

    assert_eq!(h.balance(&h.seller), 9_900);
    assert_eq!(h.c().get_accrued_fees(), 100);
    assert_eq!(h.balance(&h.escrow), 100);
}

/// `claim_expiry_refund` was the last entrypoint still using the bare layout,
/// so it trapped on every enveloped trade.
#[test]
fn expiry_refund_reads_and_writes_the_envelope() {
    let h = H::new();
    let id = h.funded();
    h.env.ledger().with_mut(|l| l.timestamp = NOW + 999);
    assert!(h.c().try_claim_expiry_refund(&id, &h.buyer).is_err());

    h.env.ledger().with_mut(|l| l.timestamp = NOW + 1_000);
    h.c().claim_expiry_refund(&id, &h.buyer);

    assert_eq!(h.balance(&h.buyer), AMOUNT);
    assert_eq!(h.balance(&h.escrow), 0);
    assert_eq!(h.stored_envelope(id).status, TradeStatus::Cancelled);
    assert!(h.c().try_claim_expiry_refund(&id, &h.buyer).is_err());
}
