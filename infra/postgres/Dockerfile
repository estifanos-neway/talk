# PostgreSQL 18 with pgBackRest, for Talk. Built by CI (.github/workflows/image.yml, as talk-postgres:main), never on a server.
FROM postgres:18.6-trixie
RUN apt-get update \
 && apt-get install -y --no-install-recommends pgbackrest ca-certificates \
 && rm -rf /var/lib/apt/lists/* \
 && install -d -o postgres -g postgres -m 750 /var/lib/pgbackrest /var/log/pgbackrest /var/spool/pgbackrest /tmp/pgbackrest
COPY pgbackrest.conf /etc/pgbackrest/pgbackrest.conf
# pgbackrest-b2: the name must contain "pgbackrest", which pgBackRest checks for in archive_command.
COPY --chmod=755 pgbr /usr/local/bin/pgbackrest-b2
RUN ln -s pgbackrest-b2 /usr/local/bin/pgbr
