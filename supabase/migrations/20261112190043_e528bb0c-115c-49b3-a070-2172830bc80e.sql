-- profiles: hide the verification document path from other users
REVOKE SELECT ON public.profiles FROM anon, authenticated;
GRANT SELECT (id, nome, telefone, tipo, status_moradia, media_estrelas, created_at, updated_at, tipo_conta, verificado, proprietario_declarado_em, total_avaliacoes, avatar_url) ON public.profiles TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.meu_documento_url()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT documento_url FROM public.profiles WHERE id = auth.uid()
$$;
REVOKE EXECUTE ON FUNCTION public.meu_documento_url() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.meu_documento_url() TO authenticated;

-- grupo_membros: only group members, the leader, or owners receiving the group's request
CREATE OR REPLACE FUNCTION public.pode_ver_grupo(_grupo_id uuid, _user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.grupos g WHERE g.id = _grupo_id AND g.lider_id = _user_id)
      OR EXISTS (SELECT 1 FROM public.grupo_membros gm WHERE gm.grupo_id = _grupo_id AND gm.usuario_id = _user_id)
      OR EXISTS (SELECT 1 FROM public.solicitacoes s JOIN public.imoveis i ON i.id = s.imovel_id
                 WHERE s.grupo_id = _grupo_id AND i.proprietario_id = _user_id)
$$;
DROP POLICY IF EXISTS "Membros veem o grupo_membros" ON public.grupo_membros;
CREATE POLICY "Participantes veem o grupo_membros" ON public.grupo_membros
  FOR SELECT TO authenticated USING (public.pode_ver_grupo(grupo_id, auth.uid()));

-- imoveis: inactive listings are visible only to their owner
DROP POLICY IF EXISTS "Imoveis visiveis para todos" ON public.imoveis;
CREATE POLICY "Imoveis ativos visiveis" ON public.imoveis
  FOR SELECT TO anon, authenticated
  USING (status <> 'inativo'::public.status_imovel OR auth.uid() = proprietario_id);

-- paradas_onibus: signed-in users only
DROP POLICY IF EXISTS "Paradas visiveis para todos" ON public.paradas_onibus;
REVOKE SELECT ON public.paradas_onibus FROM anon;
CREATE POLICY "Usuarios logados veem paradas" ON public.paradas_onibus
  FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);

-- avatars: direct reads only by the owner (others use signed links)
DROP POLICY IF EXISTS "Avatares publicos" ON storage.objects;
CREATE POLICY "Usuario le o proprio avatar" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);