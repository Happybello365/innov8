//! Issue #683 — dispute response deadline enforcement.
//!
//! See `docs/dispute-response-deadline.md`.

extern crate std;

use amana_escrow::{
    DISPUTE_RESPONSE_WINDOW_CEILING_SECS, TradeStatus, auth_invoke,
    test_fixture::AdminSignerFixture,
};
use soroban_sdk::{IntoVal, String, testutils::Ledger as _, vec};

const AMOUNT: i128 = 10_000;
const START: u64 = 1_000;
const WINDOW: u64 = 86_400;

fn text(f: &AdminSignerFixture, s: &str) -> String {
    String::from_str(&f.env, s)
}

fn at(f: &AdminSignerFixture, timestamp: u64) {
    f.env.ledger().with_mut(|l| l.timestamp = timestamp);
}

/// A dispute raised by the buyer at `START`, so the seller is the respondent.
fn disputed(f: &AdminSignerFixture) -> u64 {
    let tid = f.funded_trade(AMOUNT);
    at(f, START);
    f.client()
        .initiate_dispute(&tid, &f.buyer, &text(f, "QmReason"));
    tid
}

fn with_window() -> AdminSignerFixture {
    let f = AdminSignerFixture::new();
    f.client().set_dispute_response_window(&WINDOW);
    f
}

#[test]
fn no_window_is_enforced_by_default() {
    let f = AdminSignerFixture::new();
    assert_eq!(f.client().get_dispute_response_window(), 0);
    let tid = disputed(&f);
    assert!(f.client().get_dispute_response(&tid).is_none());
    assert!(
        f.client()
            .try_respond_to_dispute(&tid, &f.seller, &text(&f, "QmResponse"))
            .is_err()
    );

    f.client().resolve_dispute(&tid, &f.mediator, &5_000u32);
    assert_eq!(f.client().get_trade(&tid).status, TradeStatus::Completed);
}

#[test]
fn a_response_lets_the_mediator_rule_before_the_deadline() {
    let f = with_window();
    let tid = disputed(&f);
    let open = f.client().get_dispute_response(&tid).unwrap();
    assert_eq!(open.respondent, f.seller);
    assert_eq!(open.deadline, START + WINDOW);
    assert_eq!(open.response_hash, None);

    let hash = text(&f, "QmResponse");
    // One second before the deadline is the last moment a response is valid.
    at(&f, START + WINDOW - 1);
    f.client().respond_to_dispute(&tid, &f.seller, &hash);
    let answered = f.client().get_dispute_response(&tid).unwrap();
    assert_eq!(answered.response_hash, Some(hash));
    assert_eq!(answered.responded_at, Some(START + WINDOW - 1));

    f.client().resolve_dispute(&tid, &f.mediator, &5_000u32);
    let fees = f.client().get_accrued_fees();
    assert_eq!(
        f.token().balance(&f.buyer) + f.token().balance(&f.seller) + fees,
        AMOUNT
    );
}

#[test]
#[should_panic(expected = "Dispute response deadline has passed")]
fn a_response_at_the_deadline_is_rejected() {
    let f = with_window();
    let tid = disputed(&f);
    at(&f, START + WINDOW);
    f.client()
        .respond_to_dispute(&tid, &f.seller, &text(&f, "QmResponse"));
}

#[test]
#[should_panic(expected = "Dispute response window is still open")]
fn the_mediator_cannot_rule_while_the_window_is_open() {
    let f = with_window();
    let tid = disputed(&f);
    at(&f, START + WINDOW - 1);
    f.client().resolve_dispute(&tid, &f.mediator, &5_000u32);
}

#[test]
fn the_mediator_can_rule_from_the_deadline_without_a_response() {
    let f = with_window();
    let tid = disputed(&f);
    at(&f, START + WINDOW);
    f.client().resolve_dispute(&tid, &f.mediator, &0u32);
    assert_eq!(f.client().get_trade(&tid).status, TradeStatus::Completed);
}

#[test]
fn quorum_votes_wait_for_the_window_too() {
    let f = with_window();
    f.client()
        .set_quorum_config(&true, &1i128, &2u32, &100u64, &1u32);
    let tid = disputed(&f);
    let rationale = text(&f, "QmRationale");

    assert!(
        f.client()
            .try_cast_dispute_vote(&tid, &f.mediator, &5_000u32, &rationale)
            .is_err()
    );
    at(&f, START + WINDOW);
    f.client()
        .cast_dispute_vote(&tid, &f.mediator, &5_000u32, &rationale);
    assert_eq!(f.client().get_dispute_votes(&tid).len(), 1);
}

#[test]
#[should_panic(expected = "Dispute response already submitted")]
fn a_second_response_is_rejected() {
    let f = with_window();
    let tid = disputed(&f);
    f.client()
        .respond_to_dispute(&tid, &f.seller, &text(&f, "QmResponse"));
    f.client()
        .respond_to_dispute(&tid, &f.seller, &text(&f, "QmSecond"));
}

#[test]
fn only_the_other_party_can_respond() {
    let f = with_window();
    let tid = disputed(&f);
    let hash = text(&f, "QmResponse");
    for caller in [&f.buyer, &f.admin, &f.mediator, &f.stranger] {
        assert!(
            f.client()
                .try_respond_to_dispute(&tid, caller, &hash)
                .is_err()
        );
    }

    // The seller cannot be impersonated either.
    let args = vec![
        &f.env,
        tid.into_val(&f.env),
        f.seller.clone().into_val(&f.env),
        hash.clone().into_val(&f.env),
    ];
    assert!(
        f.client()
            .mock_auths(&[auth_invoke!(f, &f.buyer, "respond_to_dispute", args)])
            .try_respond_to_dispute(&tid, &f.seller, &hash)
            .is_err()
    );
}

#[test]
fn the_buyer_responds_when_the_seller_raised_the_dispute() {
    let f = with_window();
    let tid = f.funded_trade(AMOUNT);
    f.client()
        .initiate_dispute(&tid, &f.seller, &text(&f, "QmReason"));
    let hash = text(&f, "QmResponse");
    assert!(
        f.client()
            .try_respond_to_dispute(&tid, &f.seller, &hash)
            .is_err()
    );
    f.client().respond_to_dispute(&tid, &f.buyer, &hash);
}

#[test]
fn changing_the_window_does_not_move_an_open_deadline() {
    let f = with_window();
    let tid = disputed(&f);
    f.client().set_dispute_response_window(&0u64);
    assert_eq!(
        f.client().get_dispute_response(&tid).unwrap().deadline,
        START + WINDOW
    );
    assert!(
        f.client()
            .try_resolve_dispute(&tid, &f.mediator, &5_000u32)
            .is_err()
    );
}

#[test]
fn window_is_admin_only_and_capped() {
    let f = AdminSignerFixture::new();
    f.client()
        .set_dispute_response_window(&DISPUTE_RESPONSE_WINDOW_CEILING_SECS);
    assert!(
        f.client()
            .try_set_dispute_response_window(&(DISPUTE_RESPONSE_WINDOW_CEILING_SECS + 1))
            .is_err()
    );

    let args = vec![&f.env, WINDOW.into_val(&f.env)];
    assert!(
        f.client()
            .mock_auths(&[auth_invoke!(
                f,
                &f.stranger,
                "set_dispute_response_window",
                args
            )])
            .try_set_dispute_response_window(&WINDOW)
            .is_err()
    );
    assert_eq!(
        f.client().get_dispute_response_window(),
        DISPUTE_RESPONSE_WINDOW_CEILING_SECS
    );
}
