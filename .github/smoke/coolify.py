"""Checks that compose.coolify.yml is valid and has every setting that compose.yml has. Standard library only."""
import json
import os
import subprocess
import sys

# Good as they are by default
OPTIONAL = {"PLENARLY_INVITATIONS_PER_DAY", "PLENARLY_INVITATIONS_PER_DAY_TOTAL"}
VALUES = {name: "x" for name in ("LEGAL_NAME", "LEGAL_ADDRESS", "LEGAL_EMAIL", "SMTP_PASSWORD")}


def services(file, *more, **env):
    command = ["docker", "compose", *more, "-f", file, "config", "--format", "json"]
    done = subprocess.run(command, env=os.environ | env, stdout=subprocess.PIPE, text=True)
    if done.returncode:
        sys.exit(f"FAILED {file} is not valid")
    return json.loads(done.stdout)["services"]


ours = services("compose.yml", "--env-file", ".github/smoke/smoke.env")
coolify = services("compose.coolify.yml", **VALUES)
missing = [f"{there}: {name}" for here, there in (("app", "plenarly-app"), ("keycloak", "plenarly-keycloak"))
           for name in sorted(ours[here]["environment"].keys() - coolify[there]["environment"].keys() - OPTIONAL)]
if missing:
    sys.exit("FAILED missing in compose.coolify.yml: " + ", ".join(missing))
print("ok     compose.coolify.yml has every setting")
