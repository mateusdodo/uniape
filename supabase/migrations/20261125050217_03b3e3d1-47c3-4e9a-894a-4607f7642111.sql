DROP FUNCTION IF EXISTS public.telefone_contato_autorizado(uuid);
DROP FUNCTION IF EXISTS public.contato_imovel_autorizado(uuid);

CREATE OR REPLACE FUNCTION public.telefone_contato_autorizado(_alvo uuid, _usuario uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.telefone
  FROM public.profiles p
  WHERE p.id = _alvo
    AND _usuario IS NOT NULL
    AND (
      p.id = _usuario
      OR EXISTS (
        SELECT 1
        FROM public.solicitacoes s
        JOIN public.imoveis i ON i.id = s.imovel_id
        WHERE s.status = 'aceita'
          AND (
            (s.solicitante_id = _usuario AND i.proprietario_id = p.id)
            OR (i.proprietario_id = _usuario AND s.solicitante_id = p.id)
          )
      )
      OR EXISTS (
        SELECT 1
        FROM public.moradias m
        WHERE m.proprietario_id = _usuario
          AND (
            m.responsavel_id = p.id
            OR EXISTS (
              SELECT 1 FROM public.moradia_moradores mm
              WHERE mm.moradia_id = m.id AND mm.morador_id = p.id
            )
          )
      )
      OR EXISTS (
        SELECT 1
        FROM public.moradias m
        WHERE m.proprietario_id = p.id
          AND (
            m.responsavel_id = _usuario
            OR EXISTS (
              SELECT 1 FROM public.moradia_moradores mm
              WHERE mm.moradia_id = m.id AND mm.morador_id = _usuario
            )
          )
      )
    );
$$;

CREATE OR REPLACE FUNCTION public.contato_imovel_autorizado(_imovel uuid, _usuario uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    NULLIF(i.contato_whatsapp, ''),
    public.telefone_contato_autorizado(i.proprietario_id, _usuario)
  )
  FROM public.imoveis i
  WHERE i.id = _imovel
    AND _usuario IS NOT NULL
    AND (
      i.proprietario_id = _usuario
      OR EXISTS (
        SELECT 1 FROM public.solicitacoes s
        WHERE s.imovel_id = i.id
          AND s.status = 'aceita'
          AND s.solicitante_id = _usuario
      )
    );
$$;

REVOKE ALL ON FUNCTION public.telefone_contato_autorizado(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.contato_imovel_autorizado(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.telefone_contato_autorizado(uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.contato_imovel_autorizado(uuid, uuid) TO service_role;

NOTIFY pgrst, 'reload schema';