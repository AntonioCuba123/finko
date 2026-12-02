#!/bin/bash
# ==========================================
# Sinapsis Dashboard - Setup Script (Ubuntu/Debian)
# ==========================================

set -e

echo "========================================="
echo "Sinapsis Dashboard - Configuración Ubuntu"
echo "========================================="
echo ""

# 1. Navegar al directorio dashboard
cd "$(dirname "$0")"

echo "📦 Paso 1: Crear entorno virtual..."
python3 -m venv venv
source venv/bin/activate

echo "📦 Paso 2: Instalar dependencias del backend..."
pip install -r backend/requirements.txt

echo "📦 Paso 3: Instalar dependencias del frontend..."
cd frontend
npm install

echo "✅ Configuración completada!"
echo ""
echo "🚀 Para iniciar el dashboard:"
echo "   1. Levantar backend:  source venv/bin/activate && cd backend && python3 main.py"
echo "   2. Levantar frontend: cd frontend && npm run dev"
echo "   3. Acceder en:        http://localhost:3000"
echo ""
echo "📚 Para más información, ver README.md"