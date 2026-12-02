import csv
from collections import Counter, defaultdict
from pathlib import Path

def load_csv(path):
    with open(path, encoding='utf-8-sig') as f:
        return list(csv.DictReader(f))

rows = load_csv('data/pe_deuda_atendida_mef.csv')
print(f"Total registros: {len(rows)}")

# Por TIPO (Carga Financiera vs Principal)
print("\n=== POR TIPO ===")
for t, c in Counter(r['TIPO'] for r in rows).most_common():
    print(f"  {t}: {c}")

# Por MONEDA
print("\n=== POR MONEDA ===")
for m, c in Counter(r['MONEDA'] for r in rows).most_common():
    print(f"  {m}: {c}")

# Por DEUDA (Externa vs Interna)
print("\n=== POR DEUDA ===")
for d, c in Counter(r['DEUDA'] for r in rows).most_common():
    print(f"  {d}: {c}")

# Por ANIO
print("\n=== POR ANIO ===")
for a, c in sorted(Counter(r['ANIO'] for r in rows).items()):
    print(f"  {a}: {c}")

# Por FUENTE_FINANCIAMIENTO
print("\n=== POR FUENTE DE FINANCIAMIENTO ===")
for f, c in Counter(r['FUENTE_FINANCIAMIENTO'] for r in rows).most_common():
    print(f"  {f}: {c}")

# Por INSTRUMENTO
print("\n=== POR INSTRUMENTO ===")
for i, c in Counter(r['INSTRUMENTO'] for r in rows).most_common(10):
    print(f"  {i}: {c}")

# Por TASA_INTERES
print("\n=== POR TASA DE INTERES ===")
for t, c in Counter(r['TASA_INTERES'] for r in rows).most_common(15):
    print(f"  {t}: {c}")

# Por MES
print("\n=== POR MES ===")
for m, c in sorted(Counter(r['MES'] for r in rows).items()):
    print(f"  {m}: {c}")

# Totales por año (VALOR_SAD)
print("\n=== VALOR SAD POR AÑO (USD millones) ===")
by_year = defaultdict(float)
for r in rows:
    try:
        by_year[int(r['ANIO'])] += float(r['VALOR_SAD'])
    except:
        pass
for y in sorted(by_year):
    print(f"  {y}: {by_year[y]:,.2f}")