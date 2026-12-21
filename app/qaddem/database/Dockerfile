FROM postgres:17-alpine
# Peer authentication resolves the connecting container's numeric UID here.
RUN adduser -D -u 1000 qaddem_core && adduser -D -u 1001 qaddem_migrator
COPY init.sql /docker-entrypoint-initdb.d/01-roles.sql
