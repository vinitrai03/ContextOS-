-- ============================================================
-- ContextOS 0008: Compute initials from first + last name
-- ============================================================

update public.profiles
set initials = case
  when array_length(regexp_split_to_array(trim(full_name), '[\s._-]+'), 1) >= 2 then
    upper(
      left((regexp_split_to_array(trim(full_name), '[\s._-]+'))[1], 1) ||
      left((regexp_split_to_array(trim(full_name), '[\s._-]+'))[array_length(regexp_split_to_array(trim(full_name), '[\s._-]+'), 1)], 1)
    )
  else
    upper(left(coalesce(nullif(trim(full_name), ''), email), 2))
end;
