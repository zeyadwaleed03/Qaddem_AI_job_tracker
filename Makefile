.DEFAULT_GOAL := help

COMPOSE_FILE := vm-track/compose/docker-compose.yaml

.PHONY: help lint terraform-fmt app-build compose-config

help:
	@printf '%s\n' \
		'Available local targets:' \
		'  make lint           Run the configured pre-commit hooks' \
		'  make terraform-fmt  Check Terraform formatting' \
		'  make app-build      Build the app image locally as myapp:dev' \
		'  make compose-config Validate the Compose configuration without starting services'

lint:
	pre-commit run --all-files

terraform-fmt:
	terraform fmt -check -recursive terraform

app-build:
	docker build --tag myapp:dev ./app

compose-config:
	docker compose --file "$(COMPOSE_FILE)" config --quiet
