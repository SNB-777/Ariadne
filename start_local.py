"""Interactive local launcher. Never persist or echo an API key."""
from getpass import getpass
import os
import sys


def main():
    if not sys.stdin.isatty():
        raise SystemExit("Use a terminal for the private key prompt or run python server.py.")
    from questions import key_format_ok
    key = os.getenv("GEMINI_API_KEY", "").strip()
    while not key or not key_format_ok(key):
        if key:
            print("Unexpected characters. Copy the key without quotes or a variable name. Enter skips.")
        key = getpass("Optional Gemini key for an unbilled project (Enter skips): ").strip()
        if not key:
            break
    if key:
        os.environ["GEMINI_API_KEY"] = key
    else:
        os.environ.pop("GEMINI_API_KEY", None)
    if os.getenv("GEMINI_API_KEY") and input(
        "Send one test question about a refund to Gemini? [y/N] "
    ).strip().lower() == "y":
        from questions import assisted_route
        result = assisted_route("Which refund amount differs from the merchant target?")
        checks = result.get("checks", [result["tool"]])
        print(result["model"], checks)
        if not result["model"].startswith("Gemini"):
            print("Local fallback used. Gemini was not verified.")
        elif "refund" not in checks:
            print("Gemini replied but missed the refund check.")
    import uvicorn
    from server import app
    print("Open http://127.0.0.1:8766/ in Brave or Chrome. Ctrl+C stops the app.")
    uvicorn.run(app, host="127.0.0.1", port=8766)


if __name__ == "__main__":
    main()
