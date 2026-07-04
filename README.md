# FutStats - Dashboard de Resultados, Histórico, Médias e Projeções de Futebol

FutStats é uma aplicação web moderna de análise e estatística de futebol. Ela consome dados em tempo real da API do Sofascore, contornando a segurança do Cloudflare de forma ultra-rápida, para fornecer um dashboard completo com resultados do dia, históricos de confrontos recentes, médias aritméticas detalhadas, projeções de placar/ações e sugestões inteligentes de apostas.

## Recursos Principais

*   **Resultados em Tempo Real:** Listagem dinâmica das ligas do dia e dos jogos agendados com suporte a atualizações de placar e status (Ao Vivo, Intervalo, Finalizado, etc.).
*   **Navegador Rápido de Datas:** Barra superior com botões de acesso rápido para visualizar os jogos de Hoje, Amanhã e dos próximos 4 dias com um único clique.
*   **Médias & Histórico Detalhado:** Aba especial no modal de detalhes que exibe as últimas 5 partidas encerradas das equipes (com indicação de Casa `(C)` e Fora `(F)`), calcula as médias aritméticas em 7 quesitos e destaca padrões de desempenho (coincidências).
*   **Algoritmo de Projeções Cruzadas:** Projeta estatísticas para o jogo (placar, posse de bola, chutes, escanteios, faltas e laterais) cruzando o volume produzido pelo mandante/visitante com o volume sofrido pelo oponente correspondente.
*   **Sugestões de Apostas Dinâmicas:** Gera automaticamente palpites recomendados com fundamentação estatística e níveis de confiança (Alta, Média/Alta ou Média).
*   **Próximos Compromissos:** Exibe a agenda dos próximos 3 confrontos marcados para cada time.
*   **Escalações e Notas:** Visualização dinâmica dos titulares, reservas e notas individuais dos jogadores da partida.

## Pré-requisitos

Antes de iniciar, certifique-se de ter instalado em sua máquina:
*   [Python 3.9+](https://www.python.org/downloads/) (Certifique-se de marcar a opção **"Add Python to PATH"** na instalação do Windows).

## Como Executar (Instalação e Execução)

### Opção 1: Via Inicializador Automático no Windows (Recomendado)

Se você estiver no Windows, basta dar dois cliques no inicializador automático `run.bat` que criamos na pasta raiz do projeto. 

O arquivo `.bat` fará o seguinte de forma totalmente autônoma:
1.  Verificará se o Python está instalado no sistema.
2.  Instalará ou atualizará as dependências necessárias através do `requirements.txt`.
3.  Iniciará o servidor FastAPI local na porta `8000`.
4.  Abrirá o seu navegador padrão automaticamente no endereço da aplicação: [http://127.0.0.1:8000](http://127.0.0.1:8000).

---

### Opção 2: Manualmente via Terminal ou PowerShell (Qualquer OS)

1.  Abra o terminal na pasta raiz do projeto.
2.  Instale as dependências executando o comando:
    ```bash
    pip install -r requirements.txt
    ```
3.  Inicie o servidor web executando o script principal:
    ```bash
    python app.py
    ```
4.  Abra o navegador e acesse o endereço:
    [http://127.0.0.1:8000](http://127.0.0.1:8000)

## Estrutura do Projeto

*   `app.py`: Backend FastAPI responsável pelas requisições bypass do Sofascore, cálculos de médias, próximos jogos e projeções.
*   `static/`: Pasta que contém os arquivos do frontend web da aplicação:
    *   `index.html`: Estrutura HTML do painel e do modal.
    *   `style.css`: Estilização premium dark mode com efeito glassmorphism.
    *   `app.js`: Lógica JavaScript de requisições AJAX, controle de datas rápidas e renderização do DOM.
*   `run.bat`: Inicializador automático de dois cliques para Windows.
*   `requirements.txt`: Arquivo com a listagem de bibliotecas Python necessárias para execução do backend.
