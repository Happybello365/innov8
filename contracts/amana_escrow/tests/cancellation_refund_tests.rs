//! Issue #682 — refund rules when a trade is cancelled.
//!
//! A cancellation returns exactly what the trade still holds: never less, and
//! never funds belonging to another trade. See `docs/trade-cancellation-refunds.md`.

extern crate std;

use amana_escrow::{TradeStatus, auth_invoke, test_fixture::AdminSignerFixture};
use soroban_sdk::{IntoVal, Vec, vec};

const AMOUNT: i128 = 10_000;

/// A `Delivered` trade split into two tranches of 4,000 and 6,000.
fn staged_delivered(f: &AdminSignerFixture) -> u64 {
    f.client().set_staged_release_enabled(&true);
    f.mint(&f.buyer, AMOUNT);
    let tranches: Vec<i128> = vec![&f.env, 4_000i128, 6_000i128];
    let tid = f.client().create_staged_trade(
        &f.buyer, &f.seller, &AMOUNT, &5000u32, &5000u32, &None, &tranches,
    );
    f.client().deposit(&tid);
    f.client().confirm_delivery(&tid);
    tid
}

/// A `Created` trade whose path payment has not been finalized.
fn pending_path_payment(f: &AdminSignerFixture) -> u64 {
    f.mint_source(&f.buyer, AMOUNT);
    let tid = f
        .client()
        .create_trade(&f.buyer, &f.seller, &AMOUNT, &5000u32, &5000u32, &None);
    let path = vec![&f.env, f.source_token_id.clone(), f.token_id.clone()];
    f.client()
        .deposit_with_path(&tid, &f.buyer, &AMOUNT, &AMOUNT, &path);
    tid
}

#[test]
fn refund_after_a_released_tranche_returns_only_the_remainder() {
    let f = AdminSignerFixture::new();
    // Another trade's escrow, which the refund must not touch.
    let other = f.funded_trade(AMOUNT);
    let tid = staged_delivered(&f);
    f.client().release_funds(&tid, &f.buyer);

    f.client().refund(&tid);

    let fees = f.client().get_accrued_fees();
    assert_eq!(f.token().balance(&f.buyer), 6_000);
    assert_eq!(f.token().balance(&f.seller) + fees, 4_000);
    assert_eq!(f.token().balance(&f.contract_id), AMOUNT + fees);
    assert_eq!(f.client().get_trade(&tid).status, TradeStatus::Cancelled);

    // The other trade can still be refunded in full.
    f.client().refund(&other);
    assert_eq!(f.token().balance(&f.buyer), 6_000 + AMOUNT);
    assert_eq!(f.token().balance(&f.contract_id), fees);
}

#[test]
fn refund_before_any_release_returns_the_full_amount() {
    let f = AdminSignerFixture::new();
    let tid = staged_delivered(&f);
    f.client().refund(&tid);
    assert_eq!(f.token().balance(&f.buyer), AMOUNT);
    assert_eq!(f.token().balance(&f.contract_id), 0);
}

#[test]
fn refund_after_partial_clawback_returns_the_remaining_escrow() {
    let f = AdminSignerFixture::new();
    let tid = f.funded_trade(AMOUNT);
    f.client().admin_clawback(&tid, &2_500i128, &f.treasury);

    f.client().cancel_trade(&tid, &f.admin);

    assert_eq!(f.token().balance(&f.treasury), 2_500);
    assert_eq!(f.token().balance(&f.buyer), 7_500);
    assert_eq!(f.token().balance(&f.contract_id), 0);
}

#[test]
fn cancel_trade_returns_a_pending_path_payment() {
    let f = AdminSignerFixture::new_with_source_token();
    for caller in [&f.buyer, &f.seller, &f.admin] {
        let before = f.source_token().balance(&f.buyer);
        let tid = pending_path_payment(&f);
        assert_eq!(f.source_token().balance(&f.contract_id), AMOUNT);

        f.client().cancel_trade(&tid, caller);

        assert_eq!(f.source_token().balance(&f.buyer), before + AMOUNT);
        assert_eq!(f.source_token().balance(&f.contract_id), 0);
        assert_eq!(f.client().get_trade(&tid).status, TradeStatus::Cancelled);
        // The intent is gone, so it can neither be finalized nor refunded again.
        assert!(
            f.client()
                .try_finalize_path_payment(&tid, &f.buyer)
                .is_err()
        );
        assert!(f.client().try_cancel_trade(&tid, caller).is_err());
    }
}

#[test]
fn cancel_by_buyer_returns_a_pending_path_payment() {
    let f = AdminSignerFixture::new_with_source_token();
    let tid = pending_path_payment(&f);
    f.client().cancel_by_buyer(&tid);
    assert_eq!(f.source_token().balance(&f.buyer), AMOUNT);
    assert_eq!(f.source_token().balance(&f.contract_id), 0);
}

#[test]
fn a_stranger_cannot_trigger_a_refund() {
    let f = AdminSignerFixture::new_with_source_token();
    let tid = pending_path_payment(&f);
    let args = vec![
        &f.env,
        tid.into_val(&f.env),
        f.stranger.clone().into_val(&f.env),
    ];
    let result = f
        .client()
        .mock_auths(&[auth_invoke!(f, &f.stranger, "cancel_trade", args)])
        .try_cancel_trade(&tid, &f.stranger);
    assert!(result.is_err());
    assert_eq!(f.source_token().balance(&f.contract_id), AMOUNT);
}

#[test]
fn repeated_request_by_one_party_does_not_refund() {
    let f = AdminSignerFixture::new();
    let tid = f.funded_trade(AMOUNT);

    f.client().cancel_trade(&tid, &f.seller);
    f.client().cancel_trade(&tid, &f.seller);
    assert_eq!(f.client().get_trade(&tid).status, TradeStatus::Funded);
    assert_eq!(f.token().balance(&f.contract_id), AMOUNT);

    f.client().cancel_trade(&tid, &f.buyer);
    assert_eq!(f.client().get_trade(&tid).status, TradeStatus::Cancelled);
    assert_eq!(f.token().balance(&f.buyer), AMOUNT);
}

#[test]
fn a_cancelled_trade_cannot_be_refunded_again() {
    let f = AdminSignerFixture::new();
    let _other = f.funded_trade(AMOUNT);
    let tid = f.funded_trade(AMOUNT);
    f.client().refund(&tid);

    assert!(f.client().try_refund(&tid).is_err());
    assert!(f.client().try_cancel_trade(&tid, &f.admin).is_err());
    assert_eq!(f.token().balance(&f.buyer), AMOUNT);
    assert_eq!(f.token().balance(&f.contract_id), AMOUNT);
}
