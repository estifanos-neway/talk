#!/bin/sh
# usage: psql.sh prod|staging "SQL"
C=talk-postgres-1; [ "$1" = staging ] && C=talk-staging-postgres-1
shift
sudo docker exec -i $C psql -U talk -d talk -At -F '	' -c "$1"
