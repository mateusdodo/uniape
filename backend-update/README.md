# Atualização do backend UniApê

Esta pasta contém os arquivos compatíveis com o adaptador Express já existente em `mateusdodo/uniape-backend`. Nenhuma alteração foi enviada automaticamente a esse repositório ou ao Render.

1. Faça uma cópia de segurança do backend e do banco.
2. Copie `src/funcoes/*.ts` desta pasta para `src/funcoes/` no backend (preserve `index.ts` e `documento.ts`; substitua também `transporte.server.ts` e copie `transporte.ts` desta atualização).
3. Copie `src/types/database.ts` para `src/types/database.ts` no backend. É uma cópia das definições geradas pelo Supabase após a atualização.
4. Se seu banco não é o Supabase conectado neste projeto (`fjvdcwcknzkcctwwuuqt`), execute `database/evolucao-dezembro.sql` no SQL Editor do banco usado em produção. Não execute novamente no banco já atualizado. O script pressupõe que as correções anteriores de privacidade já foram aplicadas.
5. Execute também `database/solicitacoes-limite-e-contatos.sql` uma vez nesse banco. Ele limita cada usuário a 3 solicitações por anúncio em 7 dias, adiciona RPCs de contato restritas à sessão e habilita a recusa segura sem depender da chave service role na listagem de solicitações.
6. No painel Storage, o bucket privado `imoveis-fotos` precisa existir, aceitar JPG/PNG/WebP e limitar arquivos a 5 MB. No banco conectado, ele já foi criado; SQL não cria buckets. Se estiver aplicando em outro banco, crie esse bucket antes de executar os scripts SQL.
7. Reinicie o backend local; após testar, envie as mudanças ao GitHub para atualizar o Render. Envie também o frontend atualizado para o repositório utilizado pela Vercel.

As novas funções são exportadas por `painel.functions.ts`; o registro automático existente em `src/funcoes/index.ts` as identifica sem alteração. `UNIAPE_API_URL` continua encaminhando as funções ao Express; sem essa variável, o aplicativo usa o modo local. Não aponte o frontend novo para um backend antigo: atualize ambos juntos.

## Comportamento

- Contas comuns não têm tag; a tag Inquilino deriva de uma moradia ativa, sem conceder poderes administrativos.
- Ficha opcional sem exigência acadêmica; bio de até 140 caracteres.
- Aviso prévio de 15 dias; apenas proprietário/responsável solicitam ou registram término. O outro confirma o acordo imediato.
- Saída unilateral é apenas um registro na plataforma, com motivo e iniciativa visíveis aos participantes; não substitui contrato legal, notificação nem autoriza despejo.
- Avaliações nos aniversários de 3, 6, 9... meses, janela de 14 dias; final peso 2. Reciprocidade revela apenas o mesmo ciclo e par de pessoas.
- Encerramento vencido é processado ao acessar o painel; sem cron de manutenção ou cobrança periódica. Datas seguem o relógio UTC do banco.
- Fotos ficam privadas no Storage; somente o proprietário pode criar links assinados para os arquivos que publica. Links duram até 10 anos, como os avatares atuais; são públicos para quem possui o link e podem ser revogados removendo o arquivo.
- Resumo coletivo divulga tendências, não médias numéricas de categorias, e só é retornado para divulgação aprovada com ao menos três fichas.
- O proprietário pode remover anúncios sem moradores ativos; a operação os arquiva para preservar histórico. A aceitação de solicitações e a criação de anúncios de quarto compartilhado são transacionais no PostgreSQL.
- Cada usuário pode enviar até 3 solicitações para o mesmo anúncio em uma janela móvel de 7 dias, contando pedidos recusados ou cancelados. Anúncios ocupados não aparecem na busca principal; quando um morador abre uma vaga, o anúncio de quarto compartilhado aparece separadamente. Informações de caminhada até o ônibus ficam na página do anúncio, não nos cards de busca.
- Inquilinos com moradia ativa só podem criar um anúncio-filho de quarto compartilhado quando o proprietário habilitou anúncios de moradores. O novo anúncio herda endereço, fotos e transporte do imóvel de origem.

## Geocodificação e transporte

Execute `database/transporte-ufc.sql`, `database/quarto-compartilhado.sql` e `database/arquivar-imovel.sql` conforme o estado do banco externo. Execute `database/acordo-inicial-grupos-perfil.sql` uma vez para habilitar o perfil privado seguro, cancelamento do acordo inicial, exclusão segura de grupos e validação adicional de solicitações.

Google Geocoding API (opcional):

1. No Google Cloud Console, selecione/crie um projeto e associe uma conta de faturamento.
2. Em APIs e serviços, habilite **Geocoding API**.
3. Crie uma chave e restrinja-a à Geocoding API. Como a chamada é servidor-servidor, não use restrição por domínio/referrer; restrinja por IP de saída apenas se o host tiver IP estático.
4. Configure `GOOGLE_MAPS_API_KEY` como segredo no Render. Para desenvolvimento local, adicione a variável somente ao `.env` local, sem prefixo `VITE_`, e reinicie o servidor. Nunca envie a chave ao navegador ou ao Git.
5. Configure cotas e alertas de faturamento no Google Cloud e confira a tabela de preços vigente; não presuma uma cota gratuita fixa.

A chave do Google é opcional e usada somente na geocodificação quando configurada. Se estiver ausente, o Google não confirmar o endereço exato ou a API retornar erro, o sistema tenta automaticamente o OpenStreetMap/Nominatim. Quando o geocodificador só encontra o trecho da rua ou não consegue associá-lo ao bairro, o proprietário escolhe o ponto do imóvel em um mapa OpenStreetMap antes de calcular a rota; o sistema não grava uma localização presumida como se fosse exata. Esse procedimento é genérico e não exige cadastrar cada rua. O percurso a pé continua sendo calculado pelo roteador pedestre OpenStreetMap (OSRM-foot), não pelo Google Maps. Anúncios antigos sem endereço/latitude/longitude ou com localização aproximada podem ser corrigidos pelo proprietário na página do anúncio.

Durante o cadastro, o proprietário pode pedir confirmação no mapa quando o reconhecimento automático não for exato ou aceitar uma aproximação pelo trecho da rua quando disponível. O anúncio identifica de forma destacada se o endereço foi localizado automaticamente, se o ponto foi marcado pelo proprietário ou se o tempo é aproximado. Se não existir trecho confiável para aproximação, o cálculo fica indisponível em vez de escolher uma rua diferente.

O cadastro recebe endereço (rua e número) e bairro, nunca latitude/longitude do navegador. As distâncias são obtidas pela rota pedestre OpenStreetMap, convertidas a 80 m/min e arredondadas para cima. Se a rota não puder ser confirmada, os minutos ficam indisponíveis em vez de usar uma estimativa em linha reta. A página do anúncio mostra a parada mais próxima em cada sentido, quando houver rota válida; os cards da busca omitem esses detalhes para manter a listagem mais limpa. O Nominatim e o roteador público são serviços comunitários sujeitos às respectivas políticas de uso e disponibilidade; não são garantidos como serviço comercial.
