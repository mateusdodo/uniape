CREATE OR REPLACE FUNCTION public.sincronizar_classificacao() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 UPDATE public.profiles p SET status_moradia=CASE WHEN EXISTS(SELECT 1 FROM public.moradia_moradores mm JOIN public.moradias m ON m.id=mm.moradia_id WHERE mm.morador_id=p.id AND m.status<>'encerrada') THEN 'morando' ELSE 'procurando' END WHERE p.id IN (SELECT morador_id FROM public.moradia_moradores WHERE moradia_id=COALESCE(NEW.id,OLD.id));
 IF NEW.status='encerrada' THEN UPDATE public.chamados_moradores SET ativo=false WHERE moradia_id=NEW.id AND ativo; END IF;
 RETURN COALESCE(NEW,OLD);
END $$;
REVOKE ALL ON FUNCTION public.sincronizar_classificacao() FROM PUBLIC,anon,authenticated;