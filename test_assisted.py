import io
import json
import unittest
from unittest.mock import patch
from questions import assisted_route

@patch.dict("os.environ", {"GEMINI_API_KEY":"test-only"})
@patch("urllib.request.urlopen")
class AssistantTests(unittest.TestCase):
    def respond(self, mock, choices):
        mock.return_value = io.BytesIO(json.dumps({"candidates":[{"content":{
            "parts":[{"text":json.dumps(choices)}]}}]}).encode())

    def test_multi(self, mock):
        self.respond(mock, ["refund","gap"])
        self.assertEqual(assisted_route("Refund and bank gap?")["checks"],["refund","gap"])
        self.assertNotIn(b"test-only",mock.call_args.args[0].data)

    def test_invalid(self, mock):
        self.respond(mock,["write"])
        self.assertEqual(assisted_route("refund")["tool"],"refund")

    def test_timeout(self,mock):
        mock.side_effect = TimeoutError()
        self.assertEqual(assisted_route("fees")["tool"],"fee")

    def test_identifier(self,mock):
        assisted_route("SET-8121 refund")
        mock.assert_not_called()
