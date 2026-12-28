"""Walks through the running Compose stack like two presenters and a visitor would. Standard library only."""
import html
import http.cookiejar
import json
import re
import secrets
import sys
import urllib.error
import urllib.parse
import urllib.request

BASE = "http://localhost:8088"
DECK = {"title": "Smoke", "slides": [{"id": "a", "kind": "CHOICE", "title": "1+1?", "text": None, "image": None, "options": ["2", "3"],
                                      "multiple": False, "hideResults": False, "low": None, "high": None}]}


class LikeABrowser(http.cookiejar.DefaultCookiePolicy):
    """Browsers send Secure cookies to http://localhost, Python does not."""

    def return_ok_secure(self, cookie, request):
        return True


class Visitor:
    def __init__(self):
        self.http = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar(LikeABrowser())))

    def open(self, url, method="GET", data=None, headers=None):
        request = urllib.request.Request(urllib.parse.urljoin(BASE, url), method=method, data=data, headers=headers or {})
        try:
            response = self.http.open(request, timeout=20)
        except urllib.error.HTTPError as error:
            response = error
        return response.getcode(), response.read().decode(errors="replace"), response.geturl()

    def api(self, method, path, body=None):
        headers = {"X-Requested-With": "JavaScript", "Content-Type": "application/json"}
        status, text, _ = self.open("/api" + path, method, json.dumps(body).encode() if body else None, headers)
        return status, json.loads(text) if status < 300 and text else None

    def register(self):
        name, password = "u" + secrets.token_hex(4), secrets.token_hex(10)
        _, page, url = self.open("/api/auth/login?prompt=create")
        action = html.unescape(re.search(r'<form[^>]*action="([^"]+)"', page).group(1))
        form = {"username": name, "email": name + "@example.test", "password": password, "password-confirm": password}
        _, _, landed = self.open(urllib.parse.urljoin(url, action), "POST", urllib.parse.urlencode(form).encode())
        check("registering leads to the presentations", landed, BASE + "/decks")
        check("the session belongs to the new user", self.api("GET", "/me"), (200, {"username": name, "email": name + "@example.test"}))


def check(what, got, wanted):
    if got != wanted:
        sys.exit(f"FAILED {what}: expected {wanted}, got {got}")
    print("ok    ", what)


visitor, alice, bob = Visitor(), Visitor(), Visitor()
check("the frontend is served", "<title>Plenarly</title>" in visitor.open("/")[1], True)
check("visitors have no presentations", visitor.api("GET", "/decks")[0], 499)
for private in ("/auth/admin/", "/auth/admin/realms", "/auth/metrics", "/q/health"):
    check(f"{private} is not public", visitor.open(private)[0], 404)

alice.register()
bob.register()
status, deck = alice.api("POST", "/decks", DECK)
check("a deck is saved", status, 201)
path = f"/decks/{deck['id']}"
check("its owner sees it", len(alice.api("GET", "/decks")[1]), 1)
check("nobody else does", bob.api("GET", "/decks"), (200, []))
check("nobody else can read it", bob.api("GET", path)[0], 404)
check("nobody else can delete it", bob.api("DELETE", path)[0], 404)
status, session = alice.api("POST", "/sessions", {"deckId": deck["id"]})
check("a session starts", status, 201)
path = f"/sessions/{session['id']}"
check("its address is the public one", alice.api("GET", path)[1]["joinBase"], BASE)
check("nobody else can steer it", bob.api("GET", path)[0], 404)
check("the audience finds it without an account", visitor.api("GET", "/rooms/" + session["code"]), (200, {"exists": True}))
check("the session ends", alice.api("POST", path + "/end")[0], 204)
check("its code stops working", visitor.api("GET", "/rooms/" + session["code"]), (200, {"exists": False}))
check("its results stay", alice.api("GET", path + "/results")[0], 200)
alice.open("/api/auth/logout")
check("logging out ends the session", alice.api("GET", "/me")[0], 499)
