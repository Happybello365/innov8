//! Cooperative member limits (#686) and the participant freeze (#687).

use amana_escrow::TradeStatus;
use amana_escrow::test_fixture::AdminSignerFixture;
use soroban_sdk::{Address, String, Vec, testutils::Address as _};

const AMOUNT: i128 = 10_000;

fn text(f: &AdminSignerFixture, s: &str) -> String {
    String::from_str(&f.env, s)
}

fn created(f: &AdminSignerFixture) -> u64 {
    f.client()
        .create_trade(&f.buyer, &f.seller, &AMOUNT, &5000u32, &5000u32, &None)
}

fn submit_manifest(f: &AdminSignerFixture, tid: u64, from: &Address) -> bool {
    f.client()
        .try_submit_manifest(&tid, from, &text(f, "QmName"), &text(f, "QmId"))
        .is_ok()
}

fn submit_evidence(f: &AdminSignerFixture, tid: u64, from: &Address) -> bool {
    f.client()
        .try_submit_evidence(&tid, from, &text(f, "QmEvidence"), &text(f, ""))
        .is_ok()
}

#[test]
fn a_seller_member_submits_the_manifest_in_the_sellers_name() {
    let f = AdminSignerFixture::new();
    let tid = f.funded_trade(AMOUNT);
    assert!(!submit_manifest(&f, tid, &f.stranger));

    f.client()
        .set_cooperative_member(&f.seller, &f.stranger, &true);
    assert!(submit_manifest(&f, tid, &f.stranger));
    assert_eq!(f.client().get_manifest(&tid).unwrap().seller, f.seller);
    // Still one manifest per trade, whoever submits it.
    assert!(!submit_manifest(&f, tid, &f.seller));
}

#[test]
fn a_buyer_member_cannot_submit_the_manifest() {
    let f = AdminSignerFixture::new();
    f.client()
        .set_cooperative_member(&f.buyer, &f.stranger, &true);
    let tid = f.funded_trade(AMOUNT);
    assert!(!submit_manifest(&f, tid, &f.stranger));
}

#[test]
fn the_buyer_cannot_submit_the_manifest_as_a_seller_member() {
    let f = AdminSignerFixture::new();
    f.client().set_cooperative_member(&f.seller, &f.buyer, &true);
    let tid = f.funded_trade(AMOUNT);
    assert!(!submit_manifest(&f, tid, &f.buyer));
}

#[test]
fn removing_a_member_takes_effect_immediately() {
    let f = AdminSignerFixture::new();
    let tid = f.funded_trade(AMOUNT);
    f.client()
        .set_cooperative_member(&f.seller, &f.stranger, &true);
    f.client()
        .set_cooperative_member(&f.seller, &f.stranger, &false);
    assert!(!f.client().is_cooperative_member(&f.seller, &f.stranger));
    assert!(!submit_manifest(&f, tid, &f.stranger));
}

#[test]
fn members_cannot_move_funds_cancel_or_dispute() {
    let f = AdminSignerFixture::new();
    for party in [&f.buyer, &f.seller] {
        let member = Address::generate(&f.env);
        f.client().set_cooperative_member(party, &member, &true);

        let tid = f.funded_trade(AMOUNT);
        assert!(f.client().try_cancel_trade(&tid, &member).is_err());
        assert!(f.client().try_claim_expiry_refund(&tid, &member).is_err());
        assert!(
            f.client()
                .try_initiate_dispute(&tid, &member, &text(&f, "QmReason"))
                .is_err()
        );
        f.client().confirm_delivery(&tid);
        assert!(f.client().try_release_funds(&tid, &member).is_err());
        assert_eq!(f.client().get_trade(&tid).status, TradeStatus::Delivered);
    }
}

#[test]
fn member_evidence_counts_towards_the_cooperatives_cap() {
    let f = AdminSignerFixture::new();
    f.client()
        .set_cooperative_member(&f.seller, &f.stranger, &true);
    let tid = f.funded_trade(AMOUNT);
    f.client()
        .initiate_dispute(&tid, &f.buyer, &text(&f, "QmDispute"));

    let cap = f.client().get_max_evidence_per_party();
    for _ in 0..cap {
        assert!(submit_evidence(&f, tid, &f.stranger));
    }
    assert!(!submit_evidence(&f, tid, &f.stranger));
    assert!(!submit_evidence(&f, tid, &f.seller));
    assert!(submit_evidence(&f, tid, &f.buyer));
    let first = f.client().get_evidence_list(&tid).get(0).unwrap();
    assert_eq!(first.submitter, f.seller);
}

#[test]
fn a_member_of_both_parties_can_act_for_neither() {
    let f = AdminSignerFixture::new();
    for party in [&f.buyer, &f.seller] {
        f.client()
            .set_cooperative_member(party, &f.stranger, &true);
    }
    let tid = f.funded_trade(AMOUNT);
    assert!(!submit_manifest(&f, tid, &f.stranger));
    f.client()
        .initiate_dispute(&tid, &f.buyer, &text(&f, "QmDispute"));
    assert!(!submit_evidence(&f, tid, &f.stranger));
}

#[test]
#[should_panic(expected = "A cooperative cannot be its own member")]
fn a_cooperative_cannot_approve_itself() {
    let f = AdminSignerFixture::new();
    f.client().set_cooperative_member(&f.seller, &f.seller, &true);
}

#[test]
fn a_seller_replaced_before_funding_is_the_one_paid() {
    let f = AdminSignerFixture::new();
    let tid = created(&f);
    f.client()
        .replace_participant(&tid, &f.seller, &f.stranger);
    assert_eq!(f.client().get_trade(&tid).seller, f.stranger);

    f.mint(&f.buyer, AMOUNT);
    f.client().deposit(&tid);
    f.client().confirm_delivery(&tid);
    f.client().release_funds(&tid, &f.buyer);
    assert_eq!(f.token().balance(&f.seller), 0);
    assert_eq!(
        f.token().balance(&f.stranger) + f.client().get_accrued_fees(),
        AMOUNT
    );
}

#[test]
fn a_replaced_buyer_funds_the_trade() {
    let f = AdminSignerFixture::new();
    let tid = created(&f);
    f.client().replace_participant(&tid, &f.buyer, &f.stranger);
    f.mint(&f.stranger, AMOUNT);
    f.client().deposit(&tid);
    assert_eq!(f.token().balance(&f.stranger), 0);
    assert_eq!(f.client().get_trade(&tid).status, TradeStatus::Funded);
}

#[test]
#[should_panic(expected = "Participants are frozen once the trade is funded")]
fn participants_are_frozen_after_funding() {
    let f = AdminSignerFixture::new();
    let tid = f.funded_trade(AMOUNT);
    f.client()
        .replace_participant(&tid, &f.seller, &f.stranger);
}

#[test]
fn participants_stay_frozen_in_every_later_state() {
    let f = AdminSignerFixture::new();
    let delivered = f.funded_trade(AMOUNT);
    f.client().confirm_delivery(&delivered);
    let disputed = f.funded_trade(AMOUNT);
    f.client()
        .initiate_dispute(&disputed, &f.buyer, &text(&f, "QmDispute"));
    let cancelled = created(&f);
    f.client().cancel_by_buyer(&cancelled);
    for tid in [delivered, disputed, cancelled] {
        assert!(
            f.client()
                .try_replace_participant(&tid, &f.seller, &f.stranger)
                .is_err()
        );
    }
}

#[test]
#[should_panic(expected = "Participants are frozen while a path payment is pending")]
fn participants_are_frozen_while_a_path_payment_is_pending() {
    let f = AdminSignerFixture::new_with_source_token();
    let tid = created(&f);
    f.mint_source(&f.buyer, 500);
    f.client()
        .deposit_with_path(&tid, &f.buyer, &500i128, &AMOUNT, &Vec::new(&f.env));
    f.client().replace_participant(&tid, &f.buyer, &f.stranger);
}

#[test]
fn replacement_must_be_new_and_current_must_be_a_party() {
    let f = AdminSignerFixture::new();
    let tid = created(&f);
    for (current, replacement) in [
        (&f.seller, &f.buyer),
        (&f.seller, &f.seller),
        (&f.stranger, &f.treasury),
    ] {
        assert!(
            f.client()
                .try_replace_participant(&tid, current, replacement)
                .is_err()
        );
    }
}
