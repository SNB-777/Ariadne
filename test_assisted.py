import io
import json
import unittest
from urllib.error import HTTPError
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

    def test_dotted_auth_key(self, mock):
        self.respond(mock, ["refund"])
        with patch.dict("os.environ", {"GEMINI_API_KEY":"AQ.fake_test-example.token"}):
            result = assisted_route("Which refund amount differs from the merchant target?")
        self.assertEqual(result["checks"], ["refund"])
        req = mock.call_args.args[0]
        self.assertEqual(req.get_header("X-goog-api-key"), "AQ.fake_test-example.token")
        self.assertNotIn(b"AQ.fake",req.data)

    def test_malformed_key(self, mock):
        for key in ['"fake"', 'key=abc', 'abc\r\nInjected: test', 'a b']:
            with patch.dict("os.environ", {"GEMINI_API_KEY":key}):
                self.assertIn("unexpected key characters",assisted_route("refund")["model"])
        mock.assert_not_called()

    def test_invalid(self, mock):
        self.respond(mock,["write"])
        self.assertEqual(assisted_route("refund")["tool"],"refund")

    def test_timeout(self,mock):
        mock.side_effect = TimeoutError()
        reply = assisted_route("Which refund amount differs from the merchant target?")
        self.assertEqual(reply["tool"],"refund")
        self.assertIn("timed out",reply["model"])

    def test_safe_error(self,mock):
        for status, tag, label in [(400,"API_KEY_INVALID","API key rejected"),(429,"","quota")]:
            mock.side_effect = HTTPError("https://example.invalid",status,"test-only",{},
                io.BytesIO((tag+" test-only").encode()))
            reply = assisted_route("Which refund amount differs from the merchant target?")
            self.assertIn(str(status),reply["model"])
            self.assertIn(label,reply["model"])
            self.assertNotIn("test-only",str(reply))
            self.assertEqual(reply["tool"],"refund")

    def test_thought_part(self,mock):
        parts = [{"thought":True,"text":"ignore"},{"text":'["refund"]'}]
        mock.return_value = io.BytesIO(json.dumps({"candidates":[{"content":{"parts":parts}}]}).encode())
        self.assertEqual(assisted_route("Refund?")["checks"],["refund"])

    def test_identifier(self,mock):
        assisted_route("SET-8121 refund")
        mock.assert_not_called()
