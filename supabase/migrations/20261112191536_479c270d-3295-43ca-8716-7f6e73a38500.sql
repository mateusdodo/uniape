REVOKE EXECUTE ON FUNCTION public.pode_ver_grupo(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pode_ver_grupo(uuid, uuid) TO authenticated;