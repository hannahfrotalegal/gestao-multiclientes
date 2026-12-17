# Gestão Multiclientes

Site (GitHub Pages + Firebase) com a gestão dos clientes e do time Frota Legal.

- **Gestão Cliente:** documentos (condutor, veículo, transportador), inspeções, auditoria presencial, ocorrências, atendimento (Octadesk) e cadastros. Todo o time vê.
- **Gestão Time:** Meu mês, documentos, atendimento, e-mails e banco de horas. A Hannah vê tudo; cada pessoa do time vê só os próprios números e a posição nos rankings, com os números das colegas **sem nome**.
- **Administração** (só Hannah): envio das bases, congelamento de meses, e-mails e banco de horas, acessos.

> **Nenhum dado fica neste repositório.** As planilhas são lidas no navegador da Hannah e só os números consolidados vão para o Firestore, protegidos pelo login e pelas regras do banco. Nomes de condutores, e-mails e telefones de solicitantes não são gravados.

## Arquivos

| Arquivo | Para quê |
|---|---|
| `index.html` | página do site |
| `css/style.css` | visual |
| `js/config.js` | **único arquivo a editar**: Firebase, e-mail master, clientes, feriados, de-para de documentos |
| `js/motor.js` | regras de cálculo dos indicadores |
| `js/leitor.js` | leitura das planilhas (roda em segundo plano no navegador) |
| `js/dados.js` | gravação, rankings anônimos, carga inicial |
| `js/store.js` | acesso ao Firebase (ou memória, no modo demonstração) |
| `js/app.js` | telas |
| `firestore.rules` | regras de segurança do banco (colar no Console do Firebase) |

Enquanto o `apiKey` do `config.js` começar com `COLE`, o site abre em **modo demonstração** (nada é gravado).

## Configuração (uma vez só)

### 1. Firebase (projeto novo)
1. Acesse https://console.firebase.google.com e clique em **Adicionar projeto**.
   - Nome: `gestao-multiclientes`.
   - Pode desativar o Google Analytics.
   - Plano **Spark** (gratuito).
2. **Authentication › Começar › Método de login › E-mail/senha**: ative.
3. **Authentication › Usuários › Adicionar usuário**: crie o login de `hannah.frotalegal@gmail.com` com uma senha.
4. **Firestore Database › Criar banco de dados**: modo de produção, local `southamerica-east1 (São Paulo)`.
5. **Firestore › Regras**: apague o conteúdo, cole o arquivo `firestore.rules` inteiro e clique em **Publicar**.
6. **⚙ Configurações do projeto › Seus apps › Web (`</>`)**: registre o app com o apelido `site` e copie os valores do `firebaseConfig` para `js/config.js`.
7. **Authentication › Configurações › Domínios autorizados**: adicione `hannahfrotalegal.github.io`.

### 2. GitHub
1. Na conta `hannahfrotalegal`, crie o repositório **`gestao-multiclientes`** (público, para o Pages gratuito; nenhum dado fica nele).
2. **Add file › Upload files**: envie todos os arquivos desta pasta, mantendo as pastas `css` e `js`.
3. **Settings › Pages**: **Deploy from a branch**, branch `main`, pasta `/ (root)`.
4. Em 1 a 2 minutos o site estará em https://hannahfrotalegal.github.io/gestao-multiclientes/

### 3. Primeira carga
1. Entre com `hannah.frotalegal@gmail.com`.
2. **Administração › Atualizar bases**: envie o arquivo `carga_inicial_gestao_multiclientes.json` e clique em **Publicar carga**. Ele traz a equipe, os indicadores de jan a nov/2026, os e-mails e o banco de horas.
3. **Administração › Usuários**: para Gabrielle, Maike e Larice, preencha o e-mail e uma senha inicial e clique em **Criar acesso**.
4. Confira os números e, em **Administração › Meses**, congele os meses fechados.

## Uso mensal
- **Atualizar bases:** envie as planilhas exportadas (pode enviar várias de uma vez). O site reconhece cada base sozinho:
  Documentos de condutor, de veículo e de transportador, Inspeções, Exportação de Inspeções (auditoria), Ocorrências, Octadesk (uma ou várias abas) e cadastros de equipamentos/condutores.
  - "Considerar até": último mês que entra nos indicadores.
  - "Mês de fechamento": a que mês pertence a foto das bases de cadastro.
  - Meses congelados não mudam.
- **E-mails e banco de horas:** digite os números do mês em **Administração › E-mails e banco de horas**.

## Regras de cálculo
- **Período:** a partir de jan/2026, só os clientes do `config.js` (amazonfrota, ceva, martins, tirolez, heinz, gvias, sdpogvyas, anglogold).
- **Time:** Gabrielle, Maike e Larice. Qualquer outra pessoa (inclusive a Hannah) entra em **Outras pessoas**. A identificação é pelo ID do usuário no Frota Legal e pelo nome no Octadesk.
- **Documento validado:** passou pela análise de alguém (aprovado **ou** reprovado), pela data da validação.
- **Sem validação (oportunidade):** documentos cadastrados no mês, em cliente ou tipo sem validação contratada.
- **SLA:** horas úteis entre o depósito e a validação (segunda a sexta, 8h às 17h, sem feriados nacionais).
- **Tipos de documento:** nomes iguais unificados pelo de-para do `config.js` (ex.: ASO = Atestado de Saúde Ocupacional).
- **Documento de transportador:** não tem validação; conta o cadastro do documento.
- **Inspeções:** contadas pela data de cadastro; os tipos "Inspeção de Segurança…" são agrupados. A validação de inspeções da Amazon é ignorada.
- **Auditoria presencial:** só inspeções do Miguel de Sousa Cardoso; resultado = situação de validação. A placa ASDFG (veículo sem cadastro) é mantida e contada à parte.
- **Ocorrências:** pela data da ocorrência; mostra válidas e expurgadas.
- **Octadesk:** o cliente vem do "Grupo responsável" (exports antigos) ou da Tag; chats de grupos de clientes fora da lista (ex.: MELI) são ignorados. Colaborador = Responsável da conversa.
- **Cadastros:** situação 1 = ativo, 2 = inativo. Inativação no mês = ativo no fechamento anterior e inativo no atual.
- **Rankings da Gestão Time:** gravados sem nomes; cada pessoa só consegue ler os próprios números.
