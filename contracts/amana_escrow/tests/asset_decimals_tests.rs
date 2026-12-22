//! Amounts are normalized to 7 decimals for comparisons only (#689).

use amana_escrow::test_fixture::AdminSignerFixture;

/// 100 whole tokens at 7 decimals.
const THRESHOLD: i128 = 1_000_000_000;

fn with_quorum(decimals: u32) -> AdminSignerFixture {
    let f = AdminSignerFixture::new();
    f.client().allow_asset(&f.token_id, &decimals);
    f.client()
        .set_quorum_config(&true, &THRESHOLD, &2u32, &100u64, &1u32);
    f
}

#[test]
fn amounts_are_converted_to_seven_decimals() {
    let f = AdminSignerFixture::new();
    for (decimals, amount, expected) in [
        (7, 12_345, 12_345),
        (6, 12_345, 123_450),
        (0, 3, 30_000_000),
        (9, 12_399, 123),
        (18, 100_000_000_000, 1),
        (18, 99_999_999_999, 0),
        (0, i128::MAX, i128::MAX),
    ] {
        f.client().allow_asset(&f.token_id, &decimals);
        assert_eq!(
            f.client().normalize_amount(&f.token_id, &amount),
            expected,
            "{amount} at {decimals} decimals"
        );
    }
}

#[test]
fn an_unregistered_asset_uses_the_tokens_own_decimals() {
    let f = AdminSignerFixture::new();
    assert_eq!(f.client().get_asset_decimals(&f.token_id), None);
    assert_eq!(f.client().normalize_amount(&f.token_id, &12_345i128), 12_345);
}

#[test]
#[should_panic(expected = "amount must not be negative")]
fn negative_amounts_are_rejected() {
    let f = AdminSignerFixture::new();
    f.client().normalize_amount(&f.token_id, &-1i128);
}

#[test]
fn the_quorum_threshold_means_the_same_for_every_asset() {
    // 100 whole tokens needs a quorum and one unit less does not.
    for (decimals, hundred_tokens) in [
        (6, 100_000_000i128),
        (7, 1_000_000_000),
        (9, 100_000_000_000),
    ] {
        let f = with_quorum(decimals);
        let at = f.funded_trade(hundred_tokens);
        let below = f.funded_trade(hundred_tokens - 1);
        assert!(f.client().requires_quorum(&at), "{decimals} decimals");
        assert!(!f.client().requires_quorum(&below), "{decimals} decimals");
    }
}

#[test]
fn payments_are_never_converted() {
    let f = with_quorum(6);
    let tid = f.funded_trade(10_000);
    f.client().confirm_delivery(&tid);
    f.client().release_funds(&tid, &f.buyer);
    assert_eq!(f.token().balance(&f.seller), 9_900);
    assert_eq!(f.client().get_accrued_fees(), 100);
}
