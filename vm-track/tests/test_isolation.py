"""Keep the published-image VM deployment independent of tracker source."""

import unittest
from pathlib import Path

import yaml

VM = Path(__file__).resolve().parents[1]


class VmIsolationTest(unittest.TestCase):
    def test_ansible_copies_only_vm_inputs(self):
        plays = yaml.safe_load((VM / "ansible/playbook.yml").read_text())
        sources = {
            task["copy"]["src"]
            for play in plays
            for task in play.get("tasks", [])
            if "copy" in task and "src" in task["copy"]
        }
        self.assertEqual(sources, {
            "{{ playbook_dir }}/../compose/",
            "{{ playbook_dir }}/../scripts/",
        })

    def test_vm_uses_published_images_without_source_mounts(self):
        services = yaml.safe_load((VM / "compose/docker-compose.yaml").read_text())["services"]
        for name in ("app1", "app2", "app3"):
            with self.subTest(service=name):
                service = services[name]
                self.assertEqual(service["image"], "zeyadwaleed2003/myapp")
                self.assertNotIn("build", service)
                self.assertNotIn("volumes", service)


if __name__ == "__main__":
    unittest.main()
