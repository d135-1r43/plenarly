#!/bin/sh
# Runs once, when the Postgres volume is empty. The app and Keycloak can't read each other's database.
set -e
for name in plenarly keycloak; do
  case $name in
    plenarly) password=$PLENARLY_DB_PASSWORD ;;
    keycloak) password=$KEYCLOAK_DB_PASSWORD ;;
  esac
  psql -v ON_ERROR_STOP=1 -v name="$name" -v password="$password" -U postgres <<'SQL'
create role :"name" login password :'password';
create database :"name" owner :"name";
revoke connect on database :"name" from public;
SQL
done
