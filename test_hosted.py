import unittest
from unittest.mock import patch
import server


@patch.object(server, "DEMO", True)
class HostedTests(unittest.TestCase):
    def setUp(self):
        server.calls.clear()
        self.addCleanup(server.calls.clear)

    @patch.dict("os.environ", {"GEMINI_API_KEY":"test-private-value"})
    @patch("questions.assisted_route")
    def test_budget_and_key(self, assisted):
        self.assertTrue(server.health()["hosted"])
        self.assertNotIn("test-private-value", str(server.example())+str(server.health()))
        assisted.return_value = {"tool":"refund", "model":"mock"}
        req = server.Question(question="refund?", assisted=True)
        for _ in range(4):
            server.ask(req)
        result = server.ask(req)
        self.assertEqual(assisted.call_count, 4)
        self.assertIn("limit", result["model"])
        self.assertEqual(result["tool"], "refund")

    def test_import_and_verify(self):
        data = server.SAMPLE.replace("SET-8121","IMPORT-8121")
        result = server.investigate_csv(server.Request(data=data))
        self.assertIn("IMPORT-8121",result["details"])
        self.assertTrue(server.check(server.Check(data=data,rows=result["rows"]))["verified"])

    def test_limit(self):
        lines = server.SAMPLE.splitlines()
        data = "\n".join([lines[0]]+lines[1:]*4)
        with self.assertRaisesRegex(ValueError,"2,000"):
            server.parse(server.Request(data=data))
