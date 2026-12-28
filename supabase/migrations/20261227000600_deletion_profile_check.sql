-- Updating profile status also evaluates the time_zone check constraint.
grant execute on function private.is_iana_time_zone(text) to arus_deletion_worker;
