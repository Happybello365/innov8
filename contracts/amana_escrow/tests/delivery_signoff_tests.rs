//! Issues #680 and #681 — buyer acceptance and seller delivery confirmation
//! signatures.
//!
//! The seller signs a delivery document hash, then the buyer signs acceptance
//! of that same hash. See `docs/delivery-signoff.md`.

extern crate std;

use amana_escrow::{MAX_HASH_LEN, TradeStatus, auth_invoke, test_fixture::AdminSignerFixture};
use soroban_sdk::{Address, IntoVal, String, Val, Vec, testutils::Ledger as _, vec};

const AMOUNT: i128 = 10_000;

fn text(f: &AdminSignerFixture, s: &str) -> String {
    String::from_str(&f.env, s)
}

fn args(f: &AdminSignerFixture, trade_id: u64, hash: &String) -> Vec<Val> {
    vec![&f.env, trade_id.into_val(&f.env), hash.into_val(&f.env)]
}

/// `accept_delivery` with only `signer`'s authorization available.
fn accept_as(f: &AdminSignerFixture, signer: &Address, trade_id: u64, hash: &String) -> bool {
    f.client()
        .mock_auths(&[auth_invoke!(
            f,
            signer,
            "accept_delivery",
            args(f, trade_id, hash)
        )])
        .try_accept_delivery(&trade_id, hash)
        .is_ok()
}

/// `confirm_seller_delivery` with only `signer`'s authorization available.
fn confirm_as(f: &AdminSignerFixture, signer: &Address, trade_id: u64, hash: &String) -> bool {
    f.client()
        .mock_auths(&[auth_invoke!(
            f,
            signer,
            "confirm_seller_delivery",
            args(f, trade_id, hash)
        )])
        .try_confirm_seller_delivery(&trade_id, hash)
        .is_ok()
}

#[test]
fn signoff_moves_trade_to_delivered_and_settles_in_full() {
    let f = AdminSignerFixture::new();
    let tid = f.funded_trade(AMOUNT);
    let hash = text(&f, "QmDeliveryNote");

    f.env.ledger().with_mut(|l| l.timestamp = 1_000);
    f.client().confirm_seller_delivery(&tid, &hash);
    // The seller's signature alone moves neither the status nor any funds.
    assert_eq!(f.client().get_trade(&tid).status, TradeStatus::Funded);
    assert_eq!(f.token().balance(&f.contract_id), AMOUNT);

    f.env.ledger().with_mut(|l| l.timestamp = 2_000);
    f.client().accept_delivery(&tid, &hash);

    let trade = f.client().get_trade(&tid);
    assert_eq!(trade.status, TradeStatus::Delivered);
    assert_eq!(trade.delivered_at, Some(2_000));
    let signoff = f.client().get_delivery_signoff(&tid).unwrap();
    assert_eq!(signoff.delivery_hash, hash);
    assert_eq!(signoff.seller_confirmed_at, 1_000);
    assert_eq!(signoff.buyer_accepted_at, Some(2_000));

    f.client().release_funds(&tid, &f.buyer);
    let fees = f.client().get_accrued_fees();
    assert_eq!(f.token().balance(&f.seller) + fees, AMOUNT);
}

#[test]
fn only_the_trade_seller_can_confirm() {
    let f = AdminSignerFixture::new();
    let tid = f.funded_trade(AMOUNT);
    let hash = text(&f, "QmDeliveryNote");

    for signer in [&f.buyer, &f.admin, &f.mediator, &f.stranger] {
        assert!(!confirm_as(&f, signer, tid, &hash));
    }
    assert!(f.client().get_delivery_signoff(&tid).is_none());
    assert!(confirm_as(&f, &f.seller, tid, &hash));
}

#[test]
fn only_the_trade_buyer_can_accept() {
    let f = AdminSignerFixture::new();
    let tid = f.funded_trade(AMOUNT);
    let hash = text(&f, "QmDeliveryNote");
    f.client().confirm_seller_delivery(&tid, &hash);

    for signer in [&f.seller, &f.admin, &f.mediator, &f.stranger] {
        assert!(!accept_as(&f, signer, tid, &hash));
    }
    assert_eq!(f.client().get_trade(&tid).status, TradeStatus::Funded);
    assert!(accept_as(&f, &f.buyer, tid, &hash));
}

#[test]
fn a_signature_does_not_carry_over_to_other_arguments() {
    let f = AdminSignerFixture::new();
    let tid = f.funded_trade(AMOUNT);
    let other = f.funded_trade(AMOUNT);
    let hash = text(&f, "QmDeliveryNote");

    // Signed for `tid`, submitted for `other`.
    let replayed = f
        .client()
        .mock_auths(&[auth_invoke!(
            f,
            &f.seller,
            "confirm_seller_delivery",
            args(&f, tid, &hash)
        )])
        .try_confirm_seller_delivery(&other, &hash);
    assert!(replayed.is_err());
    assert!(f.client().get_delivery_signoff(&other).is_none());
}

#[test]
#[should_panic(expected = "delivery_hash does not match the seller's confirmation")]
fn acceptance_of_a_different_document_is_rejected() {
    let f = AdminSignerFixture::new();
    let tid = f.funded_trade(AMOUNT);
    f.client()
        .confirm_seller_delivery(&tid, &text(&f, "QmDeliveryNote"));
    f.client().accept_delivery(&tid, &text(&f, "QmOtherNote"));
}

#[test]
#[should_panic(expected = "Seller has not confirmed delivery")]
fn acceptance_before_seller_confirmation_is_rejected() {
    let f = AdminSignerFixture::new();
    let tid = f.funded_trade(AMOUNT);
    f.client()
        .accept_delivery(&tid, &text(&f, "QmDeliveryNote"));
}

#[test]
#[should_panic(expected = "Seller has already confirmed delivery")]
fn repeated_seller_confirmation_is_rejected() {
    let f = AdminSignerFixture::new();
    let tid = f.funded_trade(AMOUNT);
    f.client()
        .confirm_seller_delivery(&tid, &text(&f, "QmDeliveryNote"));
    f.client()
        .confirm_seller_delivery(&tid, &text(&f, "QmReplacement"));
}

#[test]
#[should_panic(expected = "Trade must be funded")]
fn repeated_acceptance_is_rejected() {
    let f = AdminSignerFixture::new();
    let tid = f.funded_trade(AMOUNT);
    let hash = text(&f, "QmDeliveryNote");
    f.client().confirm_seller_delivery(&tid, &hash);
    f.client().accept_delivery(&tid, &hash);
    f.client().accept_delivery(&tid, &hash);
}

#[test]
fn signoff_requires_a_funded_trade() {
    let f = AdminSignerFixture::new();
    let hash = text(&f, "QmDeliveryNote");

    let created =
        f.client()
            .create_trade(&f.buyer, &f.seller, &AMOUNT, &5000u32, &5000u32, &None);
    assert!(
        f.client()
            .try_confirm_seller_delivery(&created, &hash)
            .is_err()
    );

    let disputed = f.funded_trade(AMOUNT);
    f.client().confirm_seller_delivery(&disputed, &hash);
    f.client()
        .initiate_dispute(&disputed, &f.buyer, &text(&f, "QmReason"));
    assert!(f.client().try_accept_delivery(&disputed, &hash).is_err());
    assert_eq!(
        f.client().get_trade(&disputed).status,
        TradeStatus::Disputed
    );
}

#[test]
fn delivery_hash_length_boundaries() {
    let f = AdminSignerFixture::new();
    let max = MAX_HASH_LEN as usize;

    let tid = f.funded_trade(AMOUNT);
    assert!(
        f.client()
            .try_confirm_seller_delivery(&tid, &text(&f, ""))
            .is_err()
    );
    assert!(
        f.client()
            .try_confirm_seller_delivery(&tid, &text(&f, &"a".repeat(max + 1)))
            .is_err()
    );
    f.client()
        .confirm_seller_delivery(&tid, &text(&f, &"a".repeat(max)));
}

#[test]
#[should_panic(expected = "Seller has confirmed delivery; use accept_delivery")]
fn confirm_delivery_cannot_bypass_the_signed_document() {
    let f = AdminSignerFixture::new();
    let tid = f.funded_trade(AMOUNT);
    f.client()
        .confirm_seller_delivery(&tid, &text(&f, "QmDeliveryNote"));
    f.client().confirm_delivery(&tid);
}

#[test]
fn confirm_delivery_is_unchanged_without_a_seller_confirmation() {
    let f = AdminSignerFixture::new();
    let tid = f.funded_trade(AMOUNT);
    f.client().confirm_delivery(&tid);
    assert_eq!(f.client().get_trade(&tid).status, TradeStatus::Delivered);
    assert!(f.client().get_delivery_signoff(&tid).is_none());
}
