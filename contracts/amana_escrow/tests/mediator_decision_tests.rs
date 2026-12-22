//! Mediator decision reasons (#684) and conflict declarations (#685).

use amana_escrow::TradeStatus;
use amana_escrow::test_fixture::AdminSignerFixture;
use soroban_sdk::{Address, String, testutils::Address as _};

const AMOUNT: i128 = 10_000;

fn text(f: &AdminSignerFixture, s: &str) -> String {
    String::from_str(&f.env, s)
}

fn disputed(f: &AdminSignerFixture) -> u64 {
    let tid = f.funded_trade(AMOUNT);
    f.client()
        .initiate_dispute(&tid, &f.buyer, &text(f, "QmDispute"));
    tid
}

fn hash_of_len(f: &AdminSignerFixture, len: usize) -> String {
    String::from_str(&f.env, &"a".repeat(len))
}

#[test]
fn a_ruling_with_a_reason_is_stored_and_conserves_funds() {
    let f = AdminSignerFixture::new();
    let tid = disputed(&f);
    let hash = text(&f, "QmReason");
    f.client()
        .resolve_dispute_with_reason(&tid, &f.mediator, &7_000u32, &hash);

    let reason = f.client().get_decision_reason(&tid).unwrap();
    assert_eq!(reason.mediator, f.mediator);
    assert_eq!(reason.seller_gets_bps, 7_000);
    assert_eq!(reason.reason_hash, hash);
    assert_eq!(f.client().get_trade(&tid).status, TradeStatus::Completed);
    assert_eq!(
        f.token().balance(&f.buyer)
            + f.token().balance(&f.seller)
            + f.client().get_accrued_fees(),
        AMOUNT
    );
}

#[test]
fn both_ruling_paths_pay_the_same() {
    let plain = AdminSignerFixture::new();
    let tid = disputed(&plain);
    plain
        .client()
        .resolve_dispute(&tid, &plain.mediator, &3_000u32);
    assert!(plain.client().get_decision_reason(&tid).is_none());

    let reasoned = AdminSignerFixture::new();
    let tid = disputed(&reasoned);
    reasoned.client().resolve_dispute_with_reason(
        &tid,
        &reasoned.mediator,
        &3_000u32,
        &text(&reasoned, "QmReason"),
    );
    assert_eq!(
        plain.token().balance(&plain.seller),
        reasoned.token().balance(&reasoned.seller)
    );
}

#[test]
fn reason_length_is_bounded() {
    let f = AdminSignerFixture::new();
    let tid = disputed(&f);
    for len in [0, 257] {
        assert!(
            f.client()
                .try_resolve_dispute_with_reason(
                    &tid,
                    &f.mediator,
                    &5_000u32,
                    &hash_of_len(&f, len)
                )
                .is_err()
        );
    }
    f.client()
        .resolve_dispute_with_reason(&tid, &f.mediator, &5_000u32, &hash_of_len(&f, 256));
}

#[test]
fn a_reason_cannot_be_replaced_by_a_second_ruling() {
    let f = AdminSignerFixture::new();
    let tid = disputed(&f);
    f.client()
        .resolve_dispute_with_reason(&tid, &f.mediator, &5_000u32, &text(&f, "QmFirst"));
    assert!(
        f.client()
            .try_resolve_dispute_with_reason(&tid, &f.mediator, &0u32, &text(&f, "QmSecond"))
            .is_err()
    );
    let reason = f.client().get_decision_reason(&tid).unwrap();
    assert_eq!(reason.reason_hash, text(&f, "QmFirst"));
}

#[test]
#[should_panic(expected = "A decision reason is required; use resolve_dispute_with_reason")]
fn the_plain_ruling_is_rejected_when_a_reason_is_required() {
    let f = AdminSignerFixture::new();
    f.client().set_dispute_policy(&true, &false);
    let tid = disputed(&f);
    f.client().resolve_dispute(&tid, &f.mediator, &5_000u32);
}

#[test]
#[should_panic(expected = "Mediator must declare conflicts before ruling")]
fn an_undeclared_mediator_cannot_rule_when_declarations_are_required() {
    let f = AdminSignerFixture::new();
    f.client().set_dispute_policy(&false, &true);
    let tid = disputed(&f);
    f.client().resolve_dispute(&tid, &f.mediator, &5_000u32);
}

#[test]
fn a_mediator_can_rule_after_declaring_no_conflict() {
    let f = AdminSignerFixture::new();
    f.client().set_dispute_policy(&false, &true);
    let tid = disputed(&f);
    f.client().declare_conflict(&tid, &f.mediator, &false);
    f.client().resolve_dispute(&tid, &f.mediator, &5_000u32);
    assert_eq!(f.client().get_trade(&tid).status, TradeStatus::Completed);
}

#[test]
#[should_panic(expected = "Mediator has declared a conflict on this dispute")]
fn a_conflicted_mediator_cannot_rule_even_when_declarations_are_optional() {
    let f = AdminSignerFixture::new();
    let tid = disputed(&f);
    f.client().declare_conflict(&tid, &f.mediator, &true);
    f.client().resolve_dispute(&tid, &f.mediator, &5_000u32);
}

#[test]
fn a_conflict_bars_one_mediator_from_one_dispute_only() {
    let f = AdminSignerFixture::new();
    let other = Address::generate(&f.env);
    f.client().add_mediator(&other);
    let (first, second) = (disputed(&f), disputed(&f));
    f.client().declare_conflict(&first, &f.mediator, &true);

    f.client().resolve_dispute(&first, &other, &5_000u32);
    f.client().resolve_dispute(&second, &f.mediator, &5_000u32);
}

#[test]
fn a_declaration_can_become_a_conflict_but_not_the_reverse() {
    let f = AdminSignerFixture::new();
    let tid = disputed(&f);
    f.client().declare_conflict(&tid, &f.mediator, &false);
    assert!(
        f.client()
            .try_declare_conflict(&tid, &f.mediator, &false)
            .is_err()
    );
    f.client().declare_conflict(&tid, &f.mediator, &true);
    assert!(
        f.client()
            .try_declare_conflict(&tid, &f.mediator, &false)
            .is_err()
    );
    let declaration = f.client().get_conflict_declaration(&tid, &f.mediator);
    assert!(declaration.unwrap().has_conflict);
}

#[test]
fn quorum_votes_need_a_declaration_too() {
    let f = AdminSignerFixture::new();
    f.client().set_dispute_policy(&false, &true);
    f.client()
        .set_quorum_config(&true, &1i128, &2u32, &100u64, &1u32);
    let tid = disputed(&f);
    let rationale = text(&f, "QmRationale");
    assert!(
        f.client()
            .try_cast_dispute_vote(&tid, &f.mediator, &5_000u32, &rationale)
            .is_err()
    );
    f.client().declare_conflict(&tid, &f.mediator, &false);
    f.client()
        .cast_dispute_vote(&tid, &f.mediator, &5_000u32, &rationale);
    // The vote is final, so a later declaration would be misleading.
    assert!(
        f.client()
            .try_declare_conflict(&tid, &f.mediator, &true)
            .is_err()
    );
}

#[test]
fn a_mediator_connected_to_a_party_must_declare_a_conflict() {
    let f = AdminSignerFixture::new();
    f.client()
        .set_cooperative_member(&f.seller, &f.mediator, &true);
    let tid = disputed(&f);
    assert!(
        f.client()
            .try_declare_conflict(&tid, &f.mediator, &false)
            .is_err()
    );
    f.client().declare_conflict(&tid, &f.mediator, &true);
}

#[test]
fn only_mediators_declare_and_only_on_open_disputes() {
    let f = AdminSignerFixture::new();
    let funded = f.funded_trade(AMOUNT);
    assert!(
        f.client()
            .try_declare_conflict(&funded, &f.mediator, &false)
            .is_err()
    );
    let tid = disputed(&f);
    for caller in [&f.buyer, &f.seller, &f.admin, &f.stranger] {
        assert!(f.client().try_declare_conflict(&tid, caller, &true).is_err());
    }
}

#[test]
fn nothing_is_required_by_default() {
    let f = AdminSignerFixture::new();
    let policy = f.client().get_dispute_policy();
    assert!(!policy.require_reason && !policy.require_declaration);
    let tid = disputed(&f);
    f.client().resolve_dispute(&tid, &f.mediator, &5_000u32);
}
