@echo off
chcp 65001 >nul
title Thi dua ne nep - DEMO (du lieu gia)
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Chua cai Node.js. Tai ban LTS tai https://nodejs.org roi bam lai file nay.
  pause
  exit /b 1
)
echo.
echo  Dang tao du lieu DEMO (hoan toan gia, khong dung toi du lieu that)...
node tools\du-lieu-mau.js
set DB_FILE=%~dp0du-lieu\demo.sqlite
set PORT=3001
set KHONG_SAO_LUU=1
echo.
echo  Mo trinh duyet: http://localhost:3001
echo  Tai khoan demo: admin / bch1 / bgh1 / gvcn10a1 ...  Mat khau: Demo12345
echo  Hoc sinh tra cuu thu: Ma 10A1-01, ma tra cuu 123456
echo.
node server.js
pause
