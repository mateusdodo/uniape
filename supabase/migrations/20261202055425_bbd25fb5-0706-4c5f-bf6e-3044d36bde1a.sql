CREATE OR REPLACE FUNCTION public.resumo_convivencia_imovel(_imovel uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE resultado jsonb;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.chamados_moradores WHERE imovel_id=_imovel AND ativo AND aprovado) THEN RETURN '{}'::jsonb; END IF;
 WITH respostas AS (
 SELECT DISTINCT p.id,e.key,e.value FROM public.profiles p JOIN public.moradia_moradores mm ON mm.morador_id=p.id JOIN public.moradias m ON m.id=mm.moradia_id CROSS JOIN LATERAL jsonb_each_text(p.ficha_convivencia) e WHERE m.imovel_id=_imovel AND m.status='ativa' AND e.key<>'bio'
 ), elegiveis AS (SELECT key FROM respostas GROUP BY key HAVING count(DISTINCT id)>=3), predominantes AS (
 SELECT DISTINCT ON(r.key) r.key,r.value FROM respostas r JOIN elegiveis e USING(key) GROUP BY r.key,r.value ORDER BY r.key,count(DISTINCT r.id) DESC,r.value
 ) SELECT COALESCE(jsonb_object_agg(key,value),'{}'::jsonb) INTO resultado FROM predominantes;
 RETURN resultado;
END $$;
REVOKE ALL ON FUNCTION public.resumo_convivencia_imovel(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.resumo_convivencia_imovel(uuid) TO service_role;