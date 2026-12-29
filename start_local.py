"""Interactive local launcher. Never persist or echo an API key."""
from getpass import getpass
import os
import sys


def main():
    if not sys.stdin.isatty():
        raise SystemExit("Use a terminal for the private key prompt or run python server.py.")
    if not os.getenv("GEMINI_API_KEY"):
        key = getpass("Optional Gemini key for an unbilled project (Enter skips): ").strip()
        if key:
            os.environ["GEMINI_API_KEY"] = key
    if os.getenv("GEMINI_API_KEY") and input(
        "Send one test question about a refund to Gemini? [y/N] "
    ).strip().lower() == "y":
        from questions import assisted_route
        result = assisted_route("Which refund amount differs from the merchant target?")
        print(result["model"], result.get("checks", [result["tool"]]))
    import uvicorn
    from server import app
    print("Open http://127.0.0.1:8766/ in Brave or Chrome. Ctrl+C stops the app.")
    uvicorn.run(app, host="127.0.0.1", port=8766)


if __name__ == "__main__":
    main()
