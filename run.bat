@echo off
title FutStats - Inicializador
echo.
echo ==========================================
echo       FutStats - Inicializador Local
echo ==========================================
echo.

:: Verifica se o Python esta instalado
python --version >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERRO] Python nao encontrado no sistema!
    echo Por favor, instale o Python 3.9+ e marque a opcao "Add Python to PATH" durante a instalacao.
    pause
    exit /b
)

echo [1/3] Verificando e instalando dependencias...
pip install -r requirements.txt
if %errorlevel% neq 0 (
    echo [AVISO] Ocorreu um problema ao instalar dependencias com 'requirements.txt'.
    echo Tentando instalar as dependencias principais diretamente...
    pip install fastapi uvicorn curl_cffi
)

echo.
echo [2/3] Iniciando o servidor local FastAPI...
echo Servidor estara disponivel em: http://127.0.0.1:8000
echo Para desligar o servidor, feche esta janela.
echo.

:: Abre o navegador padrao no endereco do FutStats
start http://127.0.0.1:8000

:: Executa a aplicacao python
python app.py

pause
