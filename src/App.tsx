import { useEffect, useMemo, useState } from 'react';
import {
  PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LabelList,
} from 'recharts';
import { FileText, Calendar, AlertCircle, Database } from 'lucide-react';
import logoCunha from './assets/logo_cunha.png';

// Função para tornar a comparação de textos "cega" a erros de digitação
const normalizarParaFiltro = (txt: string) => {
  return (txt || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // Remove acentos
    .replace(/[^\w\s]/gi, '')       // Remove pontuação
    .replace(/\s+/g, '')            // Remove espaços
    .trim();
};

const MESES_PT = [
  'Janeiro','Fevereiro','Março','Abril','Maio','Junho',
  'Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'
];

const formatMesAnoPt = (mesRef: string) => {
  // Esperado: YYYY-MM
  const m = (mesRef || '').match(/^(\d{4})-(\d{2})$/);
  if (!m) return mesRef || '';
  const ano = m[1];
  const mes = Number(m[2]);
  if (!mes || mes < 1 || mes > 12) return mesRef;
  return `${MESES_PT[mes - 1]}/${ano}`;
};

const parseValor = (raw: any) => {
  const s = String(raw ?? '').trim();
  if (!s) return 0;

  // Heurística PT-BR:
  // - "1.234,56" => 1234.56
  // - "7,8" => 7.8
  // - "24.30" => 24.30
  let t = s;

  const hasComma = t.includes(',');
  const hasDot = t.includes('.');

  if (hasComma && hasDot) {
    // assume '.' é milhar e ',' é decimal
    t = t.replace(/\./g, '').replace(',', '.');
  } else if (hasComma && !hasDot) {
    t = t.replace(',', '.');
  }

  // remove espaços e caracteres estranhos
  t = t.replace(/[^\d.-]/g, '');

  const n = Number(t);
  return Number.isFinite(n) ? n : 0;
};

// Parser delimitado respeitando aspas (CSV/DSV simples)
const parseDelimited = (text: string, delimiter: string) => {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  const pushField = () => {
    row.push(field);
    field = '';
  };

  const pushRow = () => {
    // evita empilhar linha totalmente vazia
    if (row.length > 1 || (row.length === 1 && row[0].trim() !== '')) rows.push(row);
    row = [];
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (ch === '"') {
      if (inQuotes && next === '"') {
        field += '"';
        i++; // pula aspas escapada
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (!inQuotes && ch === delimiter) {
      pushField();
      continue;
    }

    if (!inQuotes && (ch === '\n' || ch === '\r')) {
      // trata CRLF
      if (ch === '\r' && next === '\n') i++;
      pushField();
      pushRow();
      continue;
    }

    field += ch;
  }

  // flush final
  pushField();
  pushRow();

  return rows;
};

// Corrige o caso “linha inteira entre aspas” (seu NOVEMBRO ruim)
const unwrapWholeLineQuoted = (text: string) => {
  return text
    .split(/\r?\n/)
    .map(line => {
      const t = line.trim();
      if (t.startsWith('"') && t.endsWith('"')) {
        return t.slice(1, -1).replace(/""/g, '"');
      }
      return line;
    })
    .join('\n');
};

const chooseDelimiter = (headerLine: string) => {
  const semis = (headerLine.match(/;/g) || []).length;
  const commas = (headerLine.match(/,/g) || []).length;
  return semis >= commas ? ';' : ',';
};

const normalizeHeader = (h: string) =>
  (h || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

// Fetch com fallback de encoding (UTF-8 -> windows-1252)
const fetchTextSmart = async (url: string) => {
  const resp = await fetch(url);
  const buf = await resp.arrayBuffer();

  const decUtf8 = new TextDecoder('utf-8', { fatal: false });
  let txt = decUtf8.decode(buf);

  // Heurística: se aparecer muito � (replacement), tenta windows-1252
  const repl = (txt.match(/\uFFFD/g) || []).length;
  if (repl > 0) {
    try {
      const dec1252 = new TextDecoder('windows-1252', { fatal: false });
      const txt1252 = dec1252.decode(buf);
      // escolhe o que tem menos replacement
      const repl1252 = (txt1252.match(/\uFFFD/g) || []).length;
      if (repl1252 <= repl) txt = txt1252;
    } catch {
      // se o browser não suportar, mantém utf-8
    }
  }

  // remove BOM se vier como char
  txt = txt.replace(/^\uFEFF/, '');
  return txt;
};

export default function App() {
  const [unidade, setUnidade] = useState('');
  const [mes, setMes] = useState('');
  const [dados, setDados] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function init() {
      try {
        const idxResp = await fetch('/index.json');
        const arquivos: string[] = await idxResp.json();

        const textos = await Promise.all(arquivos.map(async (p: string) => fetchTextSmart(p)));

        const allRows: any[] = [];

        textos.forEach((rawText, fileIdx) => {
          if (!rawText || rawText.trim().length < 5) return;

          // detecta delimitador pelo header bruto
          const firstLine = rawText.split(/\r?\n/)[0] || '';
          const delimiter = chooseDelimiter(firstLine);

          // 1ª tentativa de parse
          let parsed = parseDelimited(rawText, delimiter);

          // Se veio “tudo em 1 coluna” e contém delimitador dentro, desembrulha e parseia de novo
          if (parsed.length && parsed[0].length === 1 && parsed[0][0].includes(delimiter)) {
            const fixedText = unwrapWholeLineQuoted(rawText);
            parsed = parseDelimited(fixedText, delimiter);
          }

          if (parsed.length < 2) return;

          const headers = parsed[0].map(normalizeHeader);
          const dataRows = parsed.slice(1);

          dataRows.forEach(cols => {
            const r: any = {};
            headers.forEach((h, i) => { r[h] = (cols[i] ?? '').trim(); });

            // compatibilidade com headers truncados (ex: "profission", "unidade_v")
            const unidadeRaw = (r.unidade || 'N/A').trim();
            const mesRaw = (r.mes_ref || r.mes || '').trim();
            const grupoRaw = (r.grupo || r.categoria || '').trim();
            const subgrupoRaw = (r.subgrupo || '').trim();
            const itemRaw = (r.item || '').trim();

            const grupoNorm = normalizarParaFiltro(grupoRaw);
            const itemNorm = (itemRaw || '')
              .toLowerCase()
              .normalize('NFD')
              .replace(/[\u0300-\u036f]/g, '');

            let cat = grupoRaw;
            let it = itemRaw;
            let indicadorKey = '';

            // Mapeamento de Categorias (ORDEM IMPORTA!)
            if (grupoNorm.includes('resumo') && grupoNorm.includes('indicador')) {
              cat = 'ResumoIndicador';
              indicadorKey = (subgrupoRaw || '').toUpperCase(); // B1..B6
              it = itemRaw; // descrição do indicador
            }
            else if (itemNorm.includes('manha')) { cat = 'Turno'; it = 'Manhã'; }
            else if (itemNorm.includes('tarde')) { cat = 'Turno'; it = 'Tarde'; }
            else if (itemNorm.includes('total de atendimentos identificados')) { cat = 'Resumo'; it = 'Total Atendimentos'; }
            else if (grupoNorm.includes('sexo')) { cat = 'Sexo'; }
            else if (grupoNorm.includes('indicador') || grupoNorm.includes('procedimento')) { cat = 'Producao'; }

            allRows.push({
              unidadeOriginal: unidadeRaw,
              unidadeFiltro: normalizarParaFiltro(unidadeRaw),
              mesOriginal: mesRaw,
              mesFiltro: normalizarParaFiltro(mesRaw),
              categoria: cat,
              item: it,
              indicadorKey, // <-- novo
              valor: parseValor(r.valor),
              arquivo: arquivos[fileIdx]
            });
          });
        });

        setDados(allRows);

        if (allRows.length) {
          const uUnicas = Array.from(new Set(allRows.map(d => d.unidadeOriginal))).sort();
          const mUnicos = Array.from(new Set(allRows.map(d => d.mesOriginal))).sort();
          setUnidade(uUnicas[0]);
          setMes(mUnicos[mUnicos.length - 1]);
        }

      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    }
    init();
  }, []);

  // FILTRO INTELIGENTE: Compara textos normalizados
  const filtered = useMemo(() => {
    return dados.filter(d =>
      d.unidadeFiltro === normalizarParaFiltro(unidade) &&
      d.mesFiltro === normalizarParaFiltro(mes)
    );
  }, [dados, unidade, mes]);

  const getChartData = (cat: string) => {
    const res: Record<string, number> = {};
    filtered
      .filter(d => (d.categoria || '').toLowerCase().includes(cat.toLowerCase()) && d.valor > 0)
      .forEach(d => {
        res[d.item] = (res[d.item] || 0) + d.valor;
      });
    return Object.keys(res).map(k => ({ name: k, value: res[k] }));
  };

  // B1..B6 usando Subgrupo => indicadorKey
  const getIndData = (key: string) => {
    const rows = filtered.filter(d => d.categoria === 'ResumoIndicador' && d.indicadorKey === key);
    return rows.map(r => ({ name: r.item, value: r.valor }));
  };

  const mesesOptions = useMemo(() => {
    const mUnicos = Array.from(new Set(dados.map(d => d.mesOriginal))).sort();
    return mUnicos.map(m => ({ value: m, label: formatMesAnoPt(m) }));
  }, [dados]);

  const unidadesOptions = useMemo(() => {
    return Array.from(new Set(dados.map(d => d.unidadeOriginal))).sort();
  }, [dados]);

  if (loading) return <div style={{ padding: 50, textAlign: 'center' }}>Carregando dados...</div>;

  const total = filtered.find(d => d.item === 'Total Atendimentos')?.valor || 0;
  const sexoData = getChartData('Sexo');
  const turnoData = getChartData('Turno');

  return (
    <div style={{ padding: '20px', minHeight: '100vh', backgroundImage: `url('/background.png')`, backgroundSize: 'cover' }}>
      <header style={{ marginBottom: '20px', backgroundColor: 'white', padding: '15px', borderRadius: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', boxShadow: '0 2px 4px rgba(0,0,0,0.1)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
          <img src={logoCunha} alt="Logo" style={{ height: '60px' }} />
          <h1 style={{ fontSize: '18px', color: '#2c3e50' }}>DASHBOARD CUNHA</h1>
        </div>

        <div style={{ display: 'flex', gap: '10px' }}>
          <select value={unidade} onChange={e => setUnidade(e.target.value)}>
            {unidadesOptions.map(u => <option key={u} value={u}>{u}</option>)}
          </select>

          <select value={mes} onChange={e => setMes(e.target.value)}>
            {mesesOptions.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>
        </div>
      </header>

      {filtered.length > 0 ? (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '15px', marginBottom: '20px' }}>
            <CardResumo icone={<FileText size={20} />} titulo="Produção Total" valor={total} cor="#3498db" />
            <CardResumo icone={<Calendar size={20} />} titulo="Mês" valor={formatMesAnoPt(mes)} cor="#f39c12" />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '20px' }}>
            <div style={{ backgroundColor: 'white', padding: '15px', borderRadius: '8px' }}>
              <h3 style={{ fontSize: '13px' }}>Sexo</h3>
              {sexoData.length > 0 ? (
                <ResponsiveContainer width="100%" height={250}>
                  <PieChart>
                    <Pie data={sexoData} cx="50%" cy="50%" innerRadius={50} outerRadius={80} dataKey="value" label>
                      {sexoData.map((_, i) => <Cell key={i} fill={['#3498db', '#FF8042'][i % 2]} />)}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div style={{ fontSize: 12, color: '#7f8c8d', padding: 20 }}>Sem dados de sexo neste arquivo/mês.</div>
              )}
            </div>

            <div style={{ backgroundColor: 'white', padding: '15px', borderRadius: '8px' }}>
              <h3 style={{ fontSize: '13px' }}>Turno</h3>
              {turnoData.length > 0 ? (
                <ResponsiveContainer width="100%" height={250}>
                  <BarChart data={turnoData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis />
                    <Tooltip />
                    <Bar dataKey="value" fill="#e67e22">
                      <LabelList dataKey="value" position="top" />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div style={{ fontSize: 12, color: '#7f8c8d', padding: 20 }}>Sem dados de turno neste arquivo/mês.</div>
              )}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '20px' }}>
            {['B1','B2','B3','B4','B5','B6'].map(k => {
              const ind = getIndData(k);
              return (
                <div key={k} style={{ backgroundColor: 'white', padding: '15px', borderRadius: '8px' }}>
                  <h4 style={{ fontSize: '12px' }}>{k}</h4>
                  {ind.length > 0 ? (
                    <ResponsiveContainer width="100%" height={150}>
                      <BarChart data={ind} layout="vertical">
                        <XAxis type="number" hide />
                        <YAxis dataKey="name" type="category" width={120} tick={{ fontSize: 9 }} />
                        <Tooltip />
                        <Bar dataKey="value" fill="#3498db">
                          <LabelList dataKey="value" position="right" fontSize={10} />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <div style={{ fontSize: 12, color: '#7f8c8d', padding: 10 }}>Sem dados do {k} para este mês.</div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <div style={{ padding: 60, textAlign: 'center', backgroundColor: '#fff', borderRadius: 8, border: '2px solid #e74c3c' }}>
          <AlertCircle size={48} color="#e74c3c" style={{ marginBottom: 15 }} />
          <h3>Dados não filtrados.</h3>
          <p>O sistema leu os dados, mas não conseguiu associar a unidade "{unidade}" ao mês "{mes}".</p>
        </div>
      )}

      {/* --- TABELA DE DEPURAÇÃO --- */}
      <div style={{ marginTop: 50, padding: 20, backgroundColor: '#f0f0f0', borderRadius: 8, fontSize: 11 }}>
        <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Database size={16} /> Verificação de Sincronia</h3>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: '#ddd' }}>
              <th>Unidade (Original)</th><th>Mês (Original)</th><th>Categoria</th><th>Item</th><th>Valor</th><th>Arquivo</th>
            </tr>
          </thead>
          <tbody>
            {dados
              .filter(x => normalizarParaFiltro(x.mesOriginal) === normalizarParaFiltro(mes))
              .slice(0, 12)
              .map((d, i) => (
              <tr key={i} style={{ borderBottom: '1px solid #ccc' }}>
                <td>{d.unidadeOriginal}</td>
                <td>{d.mesOriginal}</td>
                <td>{d.categoria}</td>
                <td>{d.item}</td>
                <td>{d.valor}</td>
                <td>{d.arquivo}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function CardResumo({ icone, titulo, valor, cor }: { icone: any, titulo: string, valor: string | number, cor: string }) {
  return (
    <div style={{ backgroundColor: 'white', padding: '20px', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '15px', borderLeft: `5px solid ${cor}` }}>
      <div style={{ color: cor }}>{icone}</div>
      <div>
        <div style={{ fontSize: '11px', color: '#7f8c8d' }}>{titulo}</div>
        <div style={{ fontSize: '16px', fontWeight: 'bold' }}>{valor}</div>
      </div>
    </div>
  );
}
