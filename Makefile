.DEFAULT_GOAL := help

COMPOSE_FILE := vm-track/compose/docker-compose.yaml

.PHONY: help lint terraform-fmt app-build test-vm-isolation compose-config

help:
	@printf '%s\n' \
		'Available local targets:' \
		'  make lint           Run the configured pre-commit hooks' \
		'  make terraform-fmt  Check Terraform formatting' \
		'  make app-build      Build the local Qaddem containers' \
		'  make test-vm-isolation  Check VM deployment isolation' \
		'  make compose-config Validate the Compose configuration without starting services'

lint:
	pre-commit run --all-files

terraform-fmt:
	terraform fmt -check -recursive terraform

app-build:
	docker compose --file app/qaddem/docker-compose.dev.yaml build

test-vm-isolation:
	python3 vm-track/tests/test_isolation.py

compose-config:
	docker compose --file "$(COMPOSE_FILE)" config --quiet
