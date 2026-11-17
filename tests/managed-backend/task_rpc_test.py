"""Real managed RPC tests; run with Python using injected server credentials.

Creates only disposable tasks, never changes the merchant policy, and cleans up.
Completion/history/transaction-clock tests are in task_rpc_transaction.sql.
"""
import concurrent.futures
import os
import unittest
import uuid

import requests


class TaskRpcTests(unittest.TestCase):
    def setUp(self):
        self.base = os.environ['SUPABASE_URL'] + '/rest/v1/'
        self.headers = {'apikey': os.environ['SUPABASE_SERVICE_ROLE_KEY']}
        self.task = str(uuid.uuid4())
        self.state = {'status': 'draft', 'taskVersion': 7}
        self.call('POST', 'shopping_tasks', {'id': self.task, 'state': self.state})

    def call(self, method, path, body=None):
        response = requests.request(method, self.base + path, headers=self.headers, json=body)
        if not response.ok:
            self.fail('Managed request failed with HTTP ' + str(response.status_code))
        return response

    def tearDown(self):
        self.call('DELETE', 'task_evidence?task_id=eq.' + self.task)
        self.call('DELETE', 'shopping_tasks?id=eq.' + self.task)

    def rpc(self, state=None, events=None):
        return requests.post(self.base + 'rpc/agent_commit_task', headers=self.headers, json={
            'p_id': self.task, 'p_revision': 0, 'p_state': state or self.state,
            'p_events': events or [], 'p_policy_version': None,
        })

    def read_task(self):
        return self.call('GET', 'shopping_tasks?id=eq.' + self.task).json()[0]

    def test_completion_requires_policy_version(self):
        response = self.rpc({'status': 'completed'})
        self.assertEqual(response.json().get('message'), 'policy_version_required')
        self.assertEqual(self.read_task()['revision'], 0)

    def test_concurrent_expected_revision_has_one_winner(self):
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            responses = list(pool.map(lambda _: self.rpc(), range(2)))
        self.assertEqual(sum(r.ok for r in responses), 1)
        self.assertEqual([r.json()['message'] for r in responses if not r.ok], ['revision_mismatch'])
        self.assertEqual(self.read_task()['revision'], 1)

    def test_evidence_failure_rolls_back_state_and_prior_evidence(self):
        response = self.rpc({'status': 'changed'}, [
            {'id': str(uuid.uuid4()), 'type': 'test', 'provenance': 'test:disposable'},
            {'id': 'invalid-uuid', 'type': 'test', 'provenance': 'test:disposable'},
        ])
        self.assertFalse(response.ok)
        self.assertEqual(self.read_task()['state'], self.state)
        self.assertEqual(self.read_task()['revision'], 0)
        self.assertEqual(self.call('GET', 'task_evidence?task_id=eq.' + self.task).json(), [])

    def test_atomic_state_evidence_and_duplicate_evidence_id(self):
        event = {'id': str(uuid.uuid4()), 'type': 'test', 'provenance': 'test:disposable'}
        response = self.rpc({'status': 'changed'}, [event, event])
        self.assertTrue(response.ok)
        self.assertEqual(response.json(), 1)
        self.assertEqual(self.read_task()['state'], {'status': 'changed'})
        self.assertEqual(len(self.call('GET', 'task_evidence?task_id=eq.' + self.task).json()), 1)


if __name__ == '__main__':
    unittest.main()