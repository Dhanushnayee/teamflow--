from django.core.exceptions import ValidationError
from django.test import SimpleTestCase

from .services import evaluate_condition, validate_conditions_and_actions


class _DummyTask:
    status = "done"
    priority = "critical"
    assignee_id = 7
    project_id = 3
    team_id = 2


class AutomationSafetyTests(SimpleTestCase):
    def test_rejects_unknown_condition_field_and_action(self):
        with self.assertRaises(ValidationError):
            validate_conditions_and_actions([{"field": "__import__", "operator": "eq", "value": "os"}], [])
        with self.assertRaises(ValidationError):
            validate_conditions_and_actions([], [{"type": "exec_python", "code": "print(1)"}])

    def test_declarative_condition_evaluation(self):
        task = _DummyTask()
        self.assertTrue(evaluate_condition(task, {"field": "status", "operator": "eq", "value": "done"}))
        self.assertTrue(evaluate_condition(task, {"field": "priority", "operator": "in", "value": ["high", "critical"]}))
        self.assertTrue(evaluate_condition(task, {"field": "assignee", "operator": "exists"}))
        self.assertFalse(evaluate_condition(task, {"field": "priority", "operator": "eq", "value": "low"}))
