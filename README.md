# Simulador de Arquitetura de Alta Disponibilidade

Este projeto é uma simulação interativa, construída com React e Vite, que demonstra visualmente os padrões de arquitetura de software utilizados para garantir alta disponibilidade e resiliência em sistemas distribuídos, especialmente sob alta carga.

O cenário simulado é o de um serviço de streaming (como a HBO Max) durante a estreia de um episódio muito aguardado, um momento clássico para o surgimento do **"Thundering Herd Problem"** (ou Problema da Manada).

## Arquitetura Implementada

O fluxo de requisições passa por várias camadas de proteção e otimização antes de atingir o serviço central. A lógica principal está implementada no arquivo `src/App.jsx` e utiliza os seguintes Design Patterns:

### 1. API Gateway

Toda requisição de login passa primeiro por um **API Gateway**. Ele atua como a porta de entrada, orquestrando o fluxo e aplicando as lógicas de resiliência.

### 2. Cache-Aside (Cache Distribuído)

- **O que faz?** Antes de consultar o serviço de autenticação, o gateway verifica se já existe uma sessão ativa para aquele usuário em um cache rápido (simulando um Redis).
- **Benefício:** Se a sessão estiver em cache (`Cache Hit`), a resposta é devolvida em milissegundos, sem sobrecarregar os serviços principais. Isso resolve a grande maioria das requisições repetidas.

### 3. Circuit Breaker (Disjuntor)

- **O que faz?** O gateway "envolve" as chamadas ao serviço de autenticação central com um Circuit Breaker.
- **Funcionamento:**
  - **`CLOSED` (Fechado):** O tráfego flui normalmente.
  - **`OPEN` (Aberto):** Após um número configurado de falhas consecutivas (ex: timeouts do banco de dados), o disjuntor abre. Todas as novas requisições são imediatamente rejeitadas com uma resposta de *fallback* (ex: "Serviço instável, tente mais tarde"), sem sequer tentar contatar o serviço que está falhando. Isso dá um tempo para o serviço se recuperar.
  - **`HALF-OPEN` (Semi-Aberto):** Após um tempo, o disjuntor permite que uma única requisição passe. Se ela for bem-sucedida, ele volta ao estado `CLOSED`. Se falhar, ele permanece `OPEN`.

### 4. Backpressure (Contrapressão)

- **O que faz?** O gateway monitora o número de conexões ativas. Se esse número ultrapassar um limite seguro, ele começa a rejeitar novas requisições imediatamente.
- **Benefício:** Impede que o próprio gateway fique sobrecarregado e caia, garantindo que ele possa continuar processando as requisições que já estão em andamento.

### 5. Mensageria Assíncrona (Fila)

- **O que faz?** Após uma autenticação bem-sucedida, ao invés de executar tarefas secundárias (como registrar logs de auditoria, analytics, etc.) de forma síncrona, o sistema publica um evento em uma fila (simulando um Kafka).
- **Benefício:** A requisição do usuário é liberada muito mais rápido. Processos secundários são executados por outros serviços (consumers) de forma assíncrona, sem impactar a latência percebida pelo cliente.

## Como Executar a Simulação

Siga os passos abaixo para rodar o projeto em sua máquina local.

### Pré-requisitos

- Node.js (versão 18 ou superior)
- npm (geralmente instalado com o Node.js)

### Instalação

1.  Clone o repositório para a sua máquina:
    ```bash
    git clone <URL_DO_SEU_REPOSITORIO>
    ```

2.  Navegue até o diretório do projeto:
    ```bash
    cd simulador-hbo
    ```

3.  Instale as dependências do projeto:
    ```bash
    npm install
    ```

### Rodando o Servidor de Desenvolvimento

1.  Inicie o servidor Vite:
    ```bash
    npm run dev
    ```

2.  Abra seu navegador e acesse o endereço fornecido no terminal (geralmente `http://localhost:5173`).

### Usando o Simulador

- **Tráfego Normal:** Clica neste botão para simular um fluxo moderado e constante de requisições de login. Você verá a maioria sendo resolvida pelo cache ou pelo serviço central.
- **Thundering Herd (Estreia):** Este botão dispara uma avalanche de requisições quase simultâneas, simulando o pico de acesso durante a estreia de uma série. É aqui que você verá os padrões de resiliência (Circuit Breaker e Backpressure) entrando em ação para proteger o sistema.
- **Resetar:** Limpa os logs e as métricas, reiniciando o estado da simulação.

## Tecnologias Utilizadas

- **Frontend:** React
- **Build Tool:** Vite
- **Estilização:** Tailwind CSS
- **Ícones:** Lucide React

---

*Este projeto foi desenvolvido como uma ferramenta educacional para demonstrar conceitos complexos de arquitetura de software de forma visual e prática.*