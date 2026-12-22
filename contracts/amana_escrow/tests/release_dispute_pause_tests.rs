//! Covers accept-and-release (#692), withdrawing and reopening disputes (#693),
//! splitting unpaid milestones (#694), and pause events (#695).

extern crate std;

use amana_escrow::test_fixture::AdminSignerFixture;
use amana_escrow::{DEFAULT_PAUSE_REASON, DISPUTE_REOPEN_WINDOW_SECS, TradeStatus};
use soroban_sdk::testutils::{Address as _, Events as _, Ledger as _};
use soroban_sdk::xdr::{ContractEventBody, ScVal};
use soroban_sdk::{Address, String as SStr, vec};
use std::string::{String, ToString};
use std::vec::Vec;

/// First topic of every event published by the most recent call.
fn topics(f: &AdminSignerFixture) -> Vec<String> {
    let all = f.env.events().all();
    all.events()
        .iter()
        .filter_map(|event| {
            let ContractEventBody::V0(body) = &event.body;
            match body.topics.first() {
                Some(ScVal::Symbol(symbol)) => Some(symbol.0.to_string()),
                _ => None,
            }
        })
        .collect()
}

fn published(f: &AdminSignerFixture, topic: &str) -> usize {
    topics(f).iter().filter(|t| t.as_str() == topic).count()
}

fn balance(f: &AdminSignerFixture, who: &Address) -> i128 {
    f.token().balance(who)
}

fn status(f: &AdminSignerFixture, tid: u64) -> TradeStatus {
    f.client().get_trade(&tid).status
}

fn advance(f: &AdminSignerFixture, secs: u64) {
    f.env.ledger().with_mut(|l| l.timestamp += secs);
}

/// A funded trade of 1,000 with milestones of 300 and 700.
fn staged(f: &AdminSignerFixture) -> u64 {
    f.client().set_staged_release_enabled(&true);
    f.mint(&f.buyer, 1_000);
    let tid = f.client().create_staged_trade(
        &f.buyer,
        &f.seller,
        &1_000,
        &5000u32,
        &5000u32,
        &None,
        &vec![&f.env, 300i128, 700i128],
    );
    f.client().deposit(&tid);
    tid
}

fn dispute(f: &AdminSignerFixture, tid: u64, who: &Address) {
    f.client()
        .initiate_dispute(&tid, who, &SStr::from_str(&f.env, "QmReason"));
}

fn can_dispute(f: &AdminSignerFixture, tid: u64, who: &Address) -> bool {
    f.client()
        .try_initiate_dispute(&tid, who, &SStr::from_str(&f.env, "QmReason"))
        .is_ok()
}

// --- #692 -----------------------------------------------------------------

#[test]
fn accept_and_release_pays_the_seller_and_completes_the_trade() {
    let f = AdminSignerFixture::new();
    let tid = f.funded_trade(1_000);
    let held = f.client().address.clone();

    f.client().accept_and_release(&tid);
    assert_eq!(published(&f, "DELCNF"), 1);
    assert_eq!(published(&f, "RELSD"), 1);

    assert!(matches!(status(&f, tid), TradeStatus::Completed));
    assert_eq!(balance(&f, &f.seller), 990);
    assert_eq!(f.client().get_accrued_fees(), 10);
    assert_eq!(balance(&f, &held), 10);
}

#[test]
fn accept_and_release_matches_the_two_step_path() {
    let one = AdminSignerFixture::new();
    let tid = one.funded_trade(12_345);
    one.client().accept_and_release(&tid);

    let two = AdminSignerFixture::new();
    let tid2 = two.funded_trade(12_345);
    two.client().confirm_delivery(&tid2);
    two.client().release_funds(&tid2, &two.buyer);

    assert_eq!(balance(&one, &one.seller), balance(&two, &two.seller));
    assert_eq!(
        one.client().get_accrued_fees(),
        two.client().get_accrued_fees()
    );
    assert_eq!(
        one.client().get_trade_history(&tid).len(),
        two.client().get_trade_history(&tid2).len()
    );
}

#[test]
fn accept_and_release_pays_only_the_first_milestone() {
    let f = AdminSignerFixture::new();
    let tid = staged(&f);

    f.client().accept_and_release(&tid);
    assert_eq!(balance(&f, &f.seller), 297);
    assert!(matches!(status(&f, tid), TradeStatus::Delivered));

    f.client().release_tranche(&tid, &f.buyer);
    assert_eq!(balance(&f, &f.seller), 990);
    assert!(matches!(status(&f, tid), TradeStatus::Completed));
}

#[test]
fn accept_and_release_needs_a_funded_trade_and_runs_once() {
    let f = AdminSignerFixture::new();
    let created =
        f.client()
            .create_trade(&f.buyer, &f.seller, &1_000, &5000u32, &5000u32, &None);
    assert!(f.client().try_accept_and_release(&created).is_err());

    let disputed = f.funded_trade(1_000);
    dispute(&f, disputed, &f.buyer);
    assert!(f.client().try_accept_and_release(&disputed).is_err());

    let tid = f.funded_trade(1_000);
    f.client().accept_and_release(&tid);
    assert!(f.client().try_accept_and_release(&tid).is_err());
    assert_eq!(balance(&f, &f.seller), 990);
}

#[test]
fn a_paused_accept_and_release_does_not_confirm_delivery() {
    let f = AdminSignerFixture::new();
    let tid = f.funded_trade(1_000);
    let guardian = Address::generate(&f.env);
    f.client().add_guardian(&guardian);
    f.client().pause(&guardian);

    assert!(f.client().try_accept_and_release(&tid).is_err());
    assert!(matches!(status(&f, tid), TradeStatus::Funded));
    assert_eq!(balance(&f, &f.seller), 0);
}

// --- #693 -----------------------------------------------------------------

#[test]
fn withdrawing_a_dispute_returns_the_trade_to_funded() {
    let f = AdminSignerFixture::new();
    let tid = f.funded_trade(1_000);
    let held = f.client().address.clone();
    let deadline = f.client().get_trade(&tid).expires_at;
    dispute(&f, tid, &f.buyer);

    f.client().withdraw_dispute(&tid, &f.buyer);
    assert_eq!(published(&f, "DSPWDR"), 1);

    assert!(matches!(status(&f, tid), TradeStatus::Funded));
    assert_eq!(f.client().get_trade(&tid).expires_at, deadline);
    assert_eq!(balance(&f, &held), 1_000);
    f.client().confirm_delivery(&tid);
    f.client().release_funds(&tid, &f.buyer);
    assert_eq!(balance(&f, &f.seller), 990);
}

#[test]
fn only_the_party_who_opened_a_dispute_can_withdraw_it() {
    let f = AdminSignerFixture::new();
    let tid = f.funded_trade(1_000);
    assert!(f.client().try_withdraw_dispute(&tid, &f.buyer).is_err());
    dispute(&f, tid, &f.buyer);

    for who in [&f.seller, &f.mediator, &f.stranger, &f.admin] {
        assert!(f.client().try_withdraw_dispute(&tid, who).is_err());
    }
    f.client().withdraw_dispute(&tid, &f.buyer);
    assert!(f.client().try_withdraw_dispute(&tid, &f.buyer).is_err());
}

#[test]
fn a_dispute_cannot_be_withdrawn_once_a_mediator_votes() {
    let f = AdminSignerFixture::new();
    f.client().add_mediator(&f.mediator);
    f.client()
        .set_quorum_config(&true, &0i128, &2u32, &3_600u64, &1u32);
    let tid = f.funded_trade(1_000);
    dispute(&f, tid, &f.buyer);
    f.client().cast_dispute_vote(
        &tid,
        &f.mediator,
        &5_000u32,
        &SStr::from_str(&f.env, "QmWhy"),
    );

    assert!(f.client().try_withdraw_dispute(&tid, &f.buyer).is_err());
    assert!(matches!(status(&f, tid), TradeStatus::Disputed));
}

#[test]
fn a_withdrawn_dispute_can_be_reopened_once() {
    let f = AdminSignerFixture::new();
    let tid = f.funded_trade(1_000);
    assert!(!f.client().can_reopen_dispute(&tid, &f.buyer));

    dispute(&f, tid, &f.buyer);
    f.client().withdraw_dispute(&tid, &f.buyer);
    assert!(f.client().can_reopen_dispute(&tid, &f.buyer));
    assert!(f.client().can_reopen_dispute(&tid, &f.seller));
    assert!(!f.client().can_reopen_dispute(&tid, &f.stranger));

    dispute(&f, tid, &f.buyer);
    f.client().withdraw_dispute(&tid, &f.buyer);
    assert!(!f.client().can_reopen_dispute(&tid, &f.buyer));
    assert!(!can_dispute(&f, tid, &f.buyer));
    assert!(matches!(status(&f, tid), TradeStatus::Funded));
}

#[test]
fn the_reopening_window_includes_its_last_second() {
    let f = AdminSignerFixture::new();
    let tid = f.funded_trade(1_000);
    dispute(&f, tid, &f.buyer);
    f.client().withdraw_dispute(&tid, &f.buyer);

    advance(&f, DISPUTE_REOPEN_WINDOW_SECS);
    assert!(f.client().can_reopen_dispute(&tid, &f.buyer));
    advance(&f, 1);
    assert!(!f.client().can_reopen_dispute(&tid, &f.buyer));
    assert!(!can_dispute(&f, tid, &f.buyer));
}

#[test]
fn one_party_cannot_use_up_the_other_partys_right_to_dispute() {
    let f = AdminSignerFixture::new();
    let tid = f.funded_trade(1_000);
    dispute(&f, tid, &f.seller);
    f.client().withdraw_dispute(&tid, &f.seller);
    dispute(&f, tid, &f.seller);
    f.client().withdraw_dispute(&tid, &f.seller);
    advance(&f, DISPUTE_REOPEN_WINDOW_SECS + 1);

    assert!(!can_dispute(&f, tid, &f.seller));
    assert!(can_dispute(&f, tid, &f.buyer));
}

#[test]
fn a_settled_dispute_can_never_be_reopened() {
    let f = AdminSignerFixture::new();
    f.client().add_mediator(&f.mediator);
    let tid = f.funded_trade(1_000);
    dispute(&f, tid, &f.buyer);
    f.client().withdraw_dispute(&tid, &f.buyer);
    dispute(&f, tid, &f.buyer);
    f.client().resolve_dispute(&tid, &f.mediator, &5_000u32);
    let paid = balance(&f, &f.seller);

    assert!(!f.client().can_reopen_dispute(&tid, &f.buyer));
    assert!(!can_dispute(&f, tid, &f.buyer));
    assert!(!can_dispute(&f, tid, &f.seller));
    assert_eq!(balance(&f, &f.seller), paid);
}

// --- #694 -----------------------------------------------------------------

#[test]
fn a_split_pays_both_sides_and_leaves_paid_milestones_alone() {
    let f = AdminSignerFixture::new();
    let tid = staged(&f);
    let held = f.client().address.clone();
    f.client().accept_and_release(&tid);

    f.client().propose_refund_split(&tid, &f.buyer, &200);
    assert_eq!(published(&f, "RFSPRP"), 1);
    assert_eq!(f.client().get_refund_split(&tid).unwrap().unpaid_amount, 700);
    assert_eq!(balance(&f, &f.buyer), 0);

    f.client().accept_refund_split(&tid, &f.seller, &200);
    assert_eq!(published(&f, "RFSSTL"), 1);

    // 297 from the first milestone, then 500 less the 1% fee.
    assert_eq!(balance(&f, &f.seller), 297 + 495);
    assert_eq!(balance(&f, &f.buyer), 200);
    assert_eq!(f.client().get_accrued_fees(), 8);
    assert_eq!(balance(&f, &held), 8);
    assert!(matches!(status(&f, tid), TradeStatus::Completed));
    assert!(f.client().get_refund_split(&tid).is_none());
}

#[test]
fn a_split_accepts_zero_and_the_full_amount_but_nothing_outside() {
    for (refund, seller, fee) in [(0, 990, 10), (1_000, 0, 0)] {
        let f = AdminSignerFixture::new();
        let tid = staged(&f);
        for bad in [-1, 1_001] {
            assert!(
                f.client()
                    .try_propose_refund_split(&tid, &f.seller, &bad)
                    .is_err()
            );
        }
        f.client().propose_refund_split(&tid, &f.seller, &refund);
        f.client().accept_refund_split(&tid, &f.buyer, &refund);
        assert_eq!(balance(&f, &f.buyer), refund);
        assert_eq!(balance(&f, &f.seller), seller);
        assert_eq!(f.client().get_accrued_fees(), fee);
    }
}

#[test]
fn a_split_needs_the_other_party_and_the_proposed_amount() {
    let f = AdminSignerFixture::new();
    let tid = staged(&f);
    assert!(
        f.client()
            .try_accept_refund_split(&tid, &f.seller, &400)
            .is_err()
    );
    for who in [&f.stranger, &f.mediator, &f.admin] {
        assert!(
            f.client()
                .try_propose_refund_split(&tid, who, &400)
                .is_err()
        );
    }

    f.client().propose_refund_split(&tid, &f.buyer, &400);
    for who in [&f.buyer, &f.stranger, &f.admin] {
        assert!(f.client().try_accept_refund_split(&tid, who, &400).is_err());
    }
    // The buyer raised the amount after the seller looked at the proposal.
    f.client().propose_refund_split(&tid, &f.buyer, &900);
    assert!(
        f.client()
            .try_accept_refund_split(&tid, &f.seller, &400)
            .is_err()
    );
    assert_eq!(balance(&f, &f.buyer), 0);

    f.client().accept_refund_split(&tid, &f.seller, &900);
    assert!(
        f.client()
            .try_accept_refund_split(&tid, &f.seller, &900)
            .is_err()
    );
    assert_eq!(balance(&f, &f.buyer), 900);
}

#[test]
fn a_split_lapses_if_a_milestone_is_paid_first() {
    let f = AdminSignerFixture::new();
    let tid = staged(&f);
    f.client().propose_refund_split(&tid, &f.seller, &600);
    f.client().accept_and_release(&tid);

    assert!(
        f.client()
            .try_accept_refund_split(&tid, &f.buyer, &600)
            .is_err()
    );
    assert_eq!(balance(&f, &f.buyer), 0);
}

#[test]
fn either_party_can_cancel_a_split() {
    let f = AdminSignerFixture::new();
    let tid = staged(&f);
    assert!(f.client().try_cancel_refund_split(&tid, &f.buyer).is_err());

    for who in [&f.buyer, &f.seller] {
        f.client().propose_refund_split(&tid, &f.buyer, &400);
        assert!(
            f.client()
                .try_cancel_refund_split(&tid, &f.stranger)
                .is_err()
        );
        f.client().cancel_refund_split(&tid, who);
        assert_eq!(published(&f, "RFSCNL"), 1);
        assert!(f.client().get_refund_split(&tid).is_none());
    }
    f.client().accept_and_release(&tid);
    assert_eq!(balance(&f, &f.seller), 297);
}

#[test]
fn a_split_needs_unpaid_milestones_and_an_open_undisputed_trade() {
    let f = AdminSignerFixture::new();
    let plain = f.funded_trade(1_000);
    assert!(
        f.client()
            .try_propose_refund_split(&plain, &f.buyer, &100)
            .is_err()
    );

    let tid = staged(&f);
    f.client().propose_refund_split(&tid, &f.buyer, &400);
    dispute(&f, tid, &f.buyer);
    assert!(
        f.client()
            .try_accept_refund_split(&tid, &f.seller, &400)
            .is_err()
    );
    assert!(matches!(status(&f, tid), TradeStatus::Disputed));
}

// --- #695 -----------------------------------------------------------------

fn guardian(f: &AdminSignerFixture) -> Address {
    let guardian = Address::generate(&f.env);
    f.client().add_guardian(&guardian);
    guardian
}

#[test]
fn contract_pauses_publish_events() {
    let f = AdminSignerFixture::new();
    let g = guardian(&f);

    f.client()
        .pause_with_reason(&g, &SStr::from_str(&f.env, "incident 42"));
    assert_eq!(published(&f, "CTPAUS"), 1);
    // Pausing again replaces the reason, so it is announced again.
    f.client().pause(&g);
    assert_eq!(published(&f, "CTPAUS"), 1);
    assert_eq!(
        f.client().get_pause_metadata().unwrap().reason,
        SStr::from_str(&f.env, DEFAULT_PAUSE_REASON)
    );

    f.client().unpause(&g);
    assert_eq!(published(&f, "CTUNPS"), 1);
    f.client().unpause(&g);
    assert_eq!(published(&f, "CTUNPS"), 0);
    assert!(!f.client().is_paused());
}

#[test]
fn asset_pauses_publish_only_when_the_state_changes() {
    let f = AdminSignerFixture::new();
    let g = guardian(&f);
    let asset = f.token_id.clone();

    f.client().unpause_asset(&g, &asset);
    assert_eq!(published(&f, "ASTPAU"), 0);
    f.client().pause_asset(&g, &asset);
    assert_eq!(published(&f, "ASTPAU"), 1);
    f.client().pause_asset(&g, &asset);
    assert_eq!(published(&f, "ASTPAU"), 0);
    assert!(f.client().is_asset_paused(&asset));
    f.client().unpause_asset(&g, &asset);
    assert_eq!(published(&f, "ASTPAU"), 1);
    assert!(!f.client().is_asset_paused(&asset));
}

#[test]
fn only_a_guardian_can_pause() {
    let f = AdminSignerFixture::new();
    let asset = f.token_id.clone();
    assert!(f.client().try_pause(&f.stranger).is_err());
    assert_eq!(published(&f, "CTPAUS"), 0);
    assert!(f.client().try_pause_asset(&f.stranger, &asset).is_err());
    assert!(!f.client().is_paused());
    assert!(!f.client().is_asset_paused(&asset));
}
