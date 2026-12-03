ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS documento_enviado boolean
  GENERATED ALWAYS AS (documento_url IS NOT NULL) STORED;

CREATE OR REPLACE FUNCTION public.telefone_contato_autorizado(_alvo uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.telefone
  FROM public.profiles p
  WHERE p.id = _alvo
    AND (
      p.id = auth.uid()
      OR EXISTS (
        SELECT 1
        FROM public.solicitacoes s
        JOIN public.imoveis i ON i.id = s.imovel_id
        WHERE s.status = 'aceita'
          AND (
            (s.solicitante_id = auth.uid() AND i.proprietario_id = p.id)
            OR (i.proprietario_id = auth.uid() AND s.solicitante_id = p.id)
          )
      )
      OR EXISTS (
        SELECT 1
        FROM public.moradias m
        WHERE m.proprietario_id = auth.uid()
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
            m.responsavel_id = auth.uid()
            OR EXISTS (
              SELECT 1 FROM public.moradia_moradores mm
              WHERE mm.moradia_id = m.id AND mm.morador_id = auth.uid()
            )
          )
      )
    );
$$;

CREATE OR REPLACE FUNCTION public.contato_imovel_autorizado(_imovel uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    NULLIF(i.contato_whatsapp, ''),
    public.telefone_contato_autorizado(i.proprietario_id)
  )
  FROM public.imoveis i
  WHERE i.id = _imovel
    AND (
      i.proprietario_id = auth.uid()
      OR EXISTS (
        SELECT 1 FROM public.solicitacoes s
        WHERE s.imovel_id = i.id
          AND s.status = 'aceita'
          AND s.solicitante_id = auth.uid()
      )
    );
$$;

REVOKE ALL ON FUNCTION public.telefone_contato_autorizado(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.contato_imovel_autorizado(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.telefone_contato_autorizado(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.contato_imovel_autorizado(uuid) TO authenticated;

REVOKE SELECT ON public.profiles FROM anon, authenticated;
GRANT SELECT (
  id, nome, tipo, tipo_conta, verificado, media_estrelas, total_avaliacoes,
  avatar_url, status_moradia, documento_enviado, created_at
) ON public.profiles TO anon, authenticated;

REVOKE SELECT ON public.imoveis FROM anon, authenticated;
GRANT SELECT (
  id, proprietario_id, titulo, descricao, tipo, preco_mensal,
  vagas_disponiveis, vagas_total, bairro, proximidade, comodidades, fotos,
  status, media_estrelas, created_at, quartos, aceita_solicitacoes,
  moradores_podem_recrutar, ocupado, endereco, latitude, longitude,
  parada_ida_nome, parada_ida_minutos, parada_volta_nome,
  parada_volta_minutos, transporte_fonte
) ON public.imoveis TO anon, authenticated;

NOTIFY pgrst, 'reload schema';