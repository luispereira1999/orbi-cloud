@echo off
rem ====================================================================
rem build-report-cloud.bat
rem Compila o relatório LaTeX de Sistemas de Computação na Cloud e gera o PDF (docs\relatorio-cloud.pdf).
rem Corre o LaTeX num contentor Docker (imagem texlive/texlive), por isso não é preciso instalar o LaTeX,
rem mas o Docker Desktop tem de estar a correr.
rem Na primeira vez descarrega a imagem (cerca de 9 GB), nas seguintes usa a que já está guardada.
rem Se o PDF já existir, pergunta antes se o substitui.
rem Para outro relatório, copiar este ficheiro e trocar a pasta (docs), o ficheiro principal e o nome do PDF.
rem
rem Exemplo de uso:
rem     Compila o relatório da Cloud.
rem     - scripts\build-report-cloud.bat
rem
rem @updatedAt  19-11-2026
rem ====================================================================


setlocal

set LATEX_DIR=%~dp0..\docs\latex
set PDF_FILE=%~dp0..\docs\relatorio-cloud.pdf
set RESULT=0

if not exist "%LATEX_DIR%\main.tex" (
    echo Nao existe %LATEX_DIR%\main.tex
    set RESULT=1
    goto end
)

rem se o PDF ja existe, pergunta se o substitui (com N, termina sem compilar)
if exist "%PDF_FILE%" (
    choice /c SN /n /m "Ja existe o docs\relatorio-cloud.pdf. Substituir (S/N)? "
    if errorlevel 2 (
        echo O PDF nao foi alterado.
        goto end
    )
)

where docker >nul 2>nul
if errorlevel 1 (
    echo O Docker nao esta instalado ou nao esta no PATH.
    set RESULT=1
    goto end
)

rem o comando 'docker' pode existir sem o Docker Desktop estar a correr
docker info >nul 2>nul
if errorlevel 1 (
    echo O Docker nao esta a correr. Abrir o Docker Desktop, esperar que arranque e correr este ficheiro outra vez.
    set RESULT=1
    goto end
)

echo A compilar o relatorio da Cloud (a primeira vez demora, por causa da imagem)...

rem entra na pasta do relatório para o Docker montar um caminho simples
pushd "%LATEX_DIR%"

rem o latexmk corre o pdflatex e o biber (referências em APA 7, com o biblatex) as vezes que forem precisas
rem o -g obriga a compilar de novo mesmo que nada tenha mudado (sem ele, o latexmk diz "up-to-date" e não faz nada)
rem os ficheiros intermédios ficam em build\ (ignorada pelo Git)
docker run --rm -v "%CD%:/work" -w /work texlive/texlive:latest latexmk -g -pdf -interaction=nonstopmode -file-line-error -outdir=build main.tex
set RESULT=%ERRORLEVEL%

popd

rem com erros, o PDF antigo fica como estava
if not "%RESULT%"=="0" (
    echo.
    echo O LaTeX terminou com erros e o PDF nao foi alterado. Ver o ficheiro docs\latex\build\main.log
    goto end
)

copy /y "%LATEX_DIR%\build\main.pdf" "%PDF_FILE%" >nul
if errorlevel 1 (
    echo.
    echo Nao foi possivel substituir o docs\relatorio-cloud.pdf: pode estar aberto noutro programa.
    echo Fechar o PDF e correr este ficheiro outra vez. O PDF novo esta em docs\latex\build\main.pdf.
    set RESULT=1
    goto end
)

echo.
echo PDF gerado: docs\relatorio-cloud.pdf

:end
rem com duplo clique a janela fecharia logo, por isso espera por uma tecla
echo.
pause

endlocal & exit /b %RESULT%
