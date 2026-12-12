"""GET /api/bookings/me lists the logged-in user's own bookings, newest first."""

MY_BOOKINGS_URL = "/api/bookings/me"


def test_lists_only_my_bookings_newest_first_with_event_details(
    client, register_and_login, make_event, book
):
    me = register_and_login(email="me@example.com")["headers"]
    someone_else = register_and_login(email="other@example.com")["headers"]
    rock = make_event(name="Rock Night")
    jazz = make_event(name="Jazz Evening")
    first = book(me, rock.id, 2).json()
    book(someone_else, rock.id, 1)
    second = book(me, jazz.id, 1).json()

    response = client.get(MY_BOOKINGS_URL, headers=me)

    assert response.status_code == 200
    body = response.json()
    assert [b["id"] for b in body] == [second["id"], first["id"]]
    assert body[0]["event"]["name"] == "Jazz Evening"
    assert body[1]["event"]["name"] == "Rock Night"
    assert body[1]["tickets"] == 2


def test_no_bookings_gives_an_empty_list(client, register_and_login):
    response = client.get(MY_BOOKINGS_URL, headers=register_and_login()["headers"])

    assert response.status_code == 200
    assert response.json() == []


def test_my_bookings_requires_login(client):
    assert client.get(MY_BOOKINGS_URL).status_code == 401
