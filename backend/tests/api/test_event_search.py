"""GET /api/events/search filters upcoming events by text, category, dates and price."""

from datetime import timedelta

from decimal import Decimal

import pytest

from app.core.time import utc_now

SEARCH_URL = "/api/events/search"


@pytest.fixture
def search(client, register_and_login):
    headers = register_and_login()["headers"]

    def _search(**params):
        response = client.get(SEARCH_URL, params=params, headers=headers)
        assert response.status_code == 200, response.text
        return [event["name"] for event in response.json()]

    return _search


@pytest.fixture
def three_events(make_event):
    make_event(name="Rock Night", venue="City Arena", category="concert")
    make_event(name="Tech Summit", venue="Expo Centre", category="conference")
    make_event(name="Cup Final", venue="City Stadium", category="sports")


@pytest.mark.parametrize(
    "params, expected",
    [
        ({"name": "rock"}, ["Rock Night"]),
        ({"name": "SUMM"}, ["Tech Summit"]),
        ({"venue": "city"}, ["Rock Night", "Cup Final"]),
        ({"category": "CONF"}, ["Tech Summit"]),
        ({"name": "nothing like this"}, []),
    ],
    ids=["name", "name-upper-case", "venue-two-matches", "category", "no-match"],
)
def test_text_filters_match_partially_and_ignore_case(search, three_events, params, expected):
    assert sorted(search(**params)) == sorted(expected)


def test_percent_sign_in_search_text_is_matched_literally(search, make_event):
    make_event(name="100% Rock")
    make_event(name="1000 Voices")

    assert search(name="100%") == ["100% Rock"]


@pytest.fixture
def dated_events(make_event):
    """Three events 5, 10 and 15 days from now. Returns their start times by name."""
    base = utc_now().replace(microsecond=0)
    starts = {name: base + timedelta(days=days) for name, days in [("D5", 5), ("D10", 10), ("D15", 15)]}
    for name, starts_at in starts.items():
        make_event(name=name, starts_at=starts_at)
    return starts


def test_date_range_is_inclusive_at_both_ends(search, dated_events):
    result = search(
        date_from=dated_events["D5"].isoformat(), date_to=dated_events["D10"].isoformat()
    )

    assert result == ["D5", "D10"]


def test_date_from_alone_and_date_to_alone(search, dated_events):
    assert search(date_from=dated_events["D10"].isoformat()) == ["D10", "D15"]
    assert search(date_to=dated_events["D10"].isoformat()) == ["D5", "D10"]


def test_date_from_after_date_to_returns_422(client, register_and_login, dated_events):
    response = client.get(
        SEARCH_URL,
        params={
            "date_from": dated_events["D15"].isoformat(),
            "date_to": dated_events["D5"].isoformat(),
        },
        headers=register_and_login()["headers"],
    )

    assert response.status_code == 422


@pytest.fixture
def priced_events(make_event):
    make_event(name="Cheap", ticket_price=Decimal("99.99"))
    make_event(name="Mid", ticket_price=Decimal("250.00"))
    make_event(name="Pricey", ticket_price=Decimal("1000.00"))


def test_price_range_is_inclusive_at_both_ends(search, priced_events):
    assert sorted(search(min_price="99.99", max_price="250")) == ["Cheap", "Mid"]


def test_min_price_alone_and_max_price_alone(search, priced_events):
    assert sorted(search(min_price="250")) == ["Mid", "Pricey"]
    assert sorted(search(max_price="250.00")) == ["Cheap", "Mid"]


@pytest.mark.parametrize(
    "params",
    [{"min_price": "500", "max_price": "100"}, {"min_price": "-1"}, {"max_price": "abc"}],
    ids=["min-above-max", "negative-min", "not-a-number"],
)
def test_bad_price_filters_return_422(client, register_and_login, params):
    response = client.get(SEARCH_URL, params=params, headers=register_and_login()["headers"])

    assert response.status_code == 422


def test_filters_combine_with_and(search, make_event):
    make_event(name="Rock Night", venue="City Arena", ticket_price=Decimal("300"))
    make_event(name="Rock Morning", venue="City Arena", ticket_price=Decimal("50"))
    make_event(name="Rock Night", venue="Expo Centre", ticket_price=Decimal("300"))

    result = search(name="rock", venue="arena", min_price="100")

    assert result == ["Rock Night"]


def test_no_filters_returns_all_upcoming_soonest_first(search, make_event):
    make_event(name="Later", starts_in=timedelta(days=9))
    make_event(name="Sooner", starts_in=timedelta(days=1))

    assert search() == ["Sooner", "Later"]


def test_past_events_never_appear_even_when_they_match(search, make_event):
    make_event(name="Old Rock", starts_in=timedelta(days=-3))
    make_event(name="New Rock", starts_in=timedelta(days=3))

    assert search(name="rock", date_from=(utc_now() - timedelta(days=10)).isoformat()) == ["New Rock"]


def test_min_price_zero_is_a_real_filter_that_includes_free_events(search, make_event):
    make_event(name="Free Talk", ticket_price=Decimal("0.00"))
    make_event(name="Paid Talk", ticket_price=Decimal("50.00"))

    assert search(min_price="0", max_price="0") == ["Free Talk"]


def test_search_requires_login(client):
    assert client.get(SEARCH_URL).status_code == 401
