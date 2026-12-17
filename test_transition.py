"""Verify the director clock, including the emergency cut during a stinger."""
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import studio


class TransitionTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.time = 100000
        clock = patch.object(studio, 'clock', lambda: self.time)
        clock.start()
        self.addCleanup(clock.stop)
        self.app = studio.Studio(Path(temp.name))

    def take(self, scene, style='wipe'):
        return self.app.action(dict(cmd='take', scene=scene, rev=self.app.rev, style=style))

    def test_opening_handoff(self):
        self.take('opening')
        self.time += 11599
        with self.app.cv:
            self.assertEqual(self.app.snap()['scene'], 'opening')
            self.time += 1
            self.assertEqual(self.app.snap()['scene'], 'game')
            self.assertEqual(self.app.start, self.time)

    def test_cut_and_guard(self):
        state = self.take('game')
        self.assertEqual(state['start'] - state['wipe'], 2200)
        self.assertEqual(state['wipeDuration'], 3400)
        self.time += 3399
        with self.assertRaises(RuntimeError):
            self.take('sponsors')
        self.time += 1
        state = self.take('sponsors', 'cut')
        self.assertEqual(state['wipe'], 0)
        self.assertEqual(state['start'], self.time)

    def test_interrupt(self):
        self.take('game')
        self.time += 1700
        state = self.app.action({'cmd': 'safe'})
        self.assertEqual((state['scene'], state['wipe'], state['start']), ('standby', 0, self.time))
