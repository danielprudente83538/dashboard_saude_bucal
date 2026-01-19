import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import {
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  LineChart,
  Line,
} from 'recharts';
import { FileText, Users, Activity, Calendar, Download, LayoutDashboard } from 'lucide-react';

import logoCunha from './assets/logo_cunha.png';

type Dado = {
  unidade: string;
  mes: string; // "YYYY-MM"
  profissional: string;
  categoria: string; // "Resumo" | "Sexo" | "Procedimento" (após normalização)
  item: string;
  valor: number;
};

type CardResumoProps = {
  icone: ReactNode;
  titulo: string;
  valor: string | number;
  cor: string;
};

function CardResumo({ icone, titulo, valor, cor }: CardResumoProps) {
  return (
    <div
      style={{
        backgroundColor: 'white',
        padding: '22px',
        borderRadius: '8px',
        boxShadow: '0 2px 4px rgba(0,0,0,0.05)',
        display: 'flex',
        alignItems: 'center',
        gap: '18px',
        borderLeft: `5px solid ${cor}`,
      }}
    >
      <div style={{ color: cor, backgroundColor: `${cor}15`, padding: '10px', borderRadius: '50%' }}>
        {icone}
      </div>
      <div>
        <h4 style={{ margin: 0, color: '#7f8c8d', fontSize: '12px', textTransform: 'uppercase' }}>{titulo}</h4>
        <span style={{ fontSize: '22px', fontWeight: 'bold', color: '#2c3e50', display: 'block', marginTop: '6px' }}>
          {valor}
        </span>
      </div>
    </div>
  );
}

const CORES = ['#0088FE', '#FF8042', '#00C49F', '#FFBB28', '#FF4444', '#8884d8'];

// =======================
// CSV PARSER ROBUSTO (aceita "Mês", "Mes", "Mes_ref", etc.)
// =======================
function normalizeHeader(h: string) {
  const base = h
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // remove acentos
    .replace(/[^a-z0-9]+/g, '_') // espaços/símbolos -> _
    .replace(/^_+|_+$/g, ''); // tira _ do começo/fim

  const map: Record<string, string> = {
    unidade: 'unidade',
    unidade_de_saude: 'unidade',
    unidade_de_saude_bucal: 'unidade',

    mes: 'mes_ref',
    mesref: 'mes_ref',
    mes_referencia: 'mes_ref',
    mes_de_referencia: 'mes_ref',
    mes_ref: 'mes_ref',

    profissional: 'profissional',
    dentista: 'profissional',

    categoria: 'categoria',
    grupo: 'grupo',
    subgrupo: 'subgrupo',

    item: 'item',
    procedimento: 'item',

    valor: 'valor',
    quantidade: 'valor',
    qtd: 'valor',
  };

  return map[base] ?? base;
}

function parseCsvSemicolon(text: string): Record<string, string>[] {
  const clean = text.replace(/^\uFEFF/, '');
  const lines = clean.split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return [];

  const rawHeaders = lines[0].split(';');
  const headers = rawHeaders.map(normalizeHeader);

  return lines.slice(1).map((line) => {
    const cols = line.split(';');
    const row: Record<string, string> = {};
    headers.forEach((h, i) => {
      row[h] = (cols[i] ?? '').trim();
    });
    return row;
  });
}

function formatMes(mes: string) {
  const [yyyy, mm] = mes.split('-').map((x) => parseInt(x, 10));
  if (!yyyy || !mm) return mes;
  const nomes = [
    'Janeiro','Fevereiro','Março','Abril','Maio','Junho',
    'Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'
  ];
  return `${nomes[mm - 1]}/${yyyy}`;
}

function cortar(txt: string, max = 34) {
  return txt.length > max ? txt.slice(0, max) + '…' : txt;
}

function safeFilename(s: string) {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9-_]/g, '_');
}

// ===========================
// MAPEAMENTO PARA INDICADORES (B1–B6)
// Ajuste livre conforme seus procedimentos reais
// ===========================
type Indicador = 'B1' | 'B2' | 'B3' | 'B4' | 'B5' | 'B6' | 'OUTROS';

function indicadorPorProcedimento(nome: string): Indicador {
  const n = (nome || '').toLowerCase();

  if (n.includes('escova') || n.includes('acao coletiva') || n.includes('ação coletiva') || n.includes('supervision')) return 'B1';
  if (n.includes('profilax') || n.includes('fluor') || n.includes('fluo') || n.includes('selante') || n.includes('preven')) return 'B2';
  if (n.includes('exodont') || n.includes('extrac') || n.includes('extraç') || n.includes('extração')) return 'B3';
  if (n.includes('primeira consulta') || n.includes('consulta program')) return 'B4';
  if (n.includes('art ') || n.includes('atraum') || n.includes('restaurador atraum')) return 'B5';
  if (n.includes('tratamento conclu') || n.includes('alta') || n.includes('conclu')) return 'B6';

  return 'OUTROS';
}

function tituloIndicador(ind: Indicador) {
  switch (ind) {
    case 'B1': return 'B1 — Escovação supervisionada';
    case 'B2': return 'B2 — Procedimentos preventivos';
    case 'B3': return 'B3 — Exodontia';
    case 'B4': return 'B4 — 1ª consulta programada';
    case 'B5': return 'B5 — ART';
    case 'B6': return 'B6 — Tratamentos concluídos';
    default: return 'Outros';
  }
}

function GraficoIndicador({ titulo, data }: { titulo: string; data: { name: string; value: number }[] }) {
  return (
    <div style={{ backgroundColor: 'white', padding: '18px', borderRadius: '8px', boxShadow: '0 2px 4px rgba(0,0,0,0.08)' }}>
      <h3 style={{ borderBottom: '1px solid #eee', paddingBottom: '12px', marginBottom: '12px', fontSize: '14px', color: '#2c3e50' }}>
        {titulo}
      </h3>

      {data.length === 0 ? (
        <div style={{ color: '#7f8c8d', fontSize: 13, padding: 10 }}>Sem procedimentos mapeados para este indicador no mês selecionado.</div>
      ) : (
        <ResponsiveContainer width="100%" height={Math.max(240, data.length * 26)}>
          <BarChart data={data} layout="vertical" margin={{ top: 5, right: 10, left: 10, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis type="number" />
            <YAxis
              dataKey="name"
              type="category"
              width={220}
              tick={{ fontSize: 11 }}
              tickFormatter={(v) => cortar(String(v), 34)}
            />
            <Tooltip labelFormatter={(label) => String(label)} formatter={(value) => [value, 'Qtd']} />
            <Bar dataKey="value" fill="#3498db" barSize={20} radius={[0, 4, 4, 0]} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}

export default function App() {
  const [unidadeSelecionada, setUnidadeSelecionada] = useState('');
  const [mesSelecionado, setMesSelecionado] = useState('');

  const [dados, setDados] = useState<Dado[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  // =====================
  // CARREGA MULTI-CSV via /index.json (RAIZ do public/)
  // =====================
  useEffect(() => {
    async function carregar() {
      try {
        setCarregando(true);
        setErro(null);

        // index.json está em frontend/public/index.json => URL /index.json
        const idxResp = await fetch('/index.json');
        if (!idxResp.ok) throw new Error(`Falha ao carregar /index.json: ${idxResp.status}`);

        const arquivos: string[] = await idxResp.json();
        if (!Array.isArray(arquivos) || arquivos.length === 0) {
          throw new Error('index.json está vazio ou inválido.');
        }

        const textos = await Promise.all(
          arquivos.map(async (path) => {
            const r = await fetch(path);
            const txt = await r.text();

            // Se o path estiver errado, Vite pode devolver HTML com status 200
            const inicio = txt.trim().slice(0, 40).toLowerCase();
            if (inicio.startsWith('<!doctype') || inicio.startsWith('<html')) {
              throw new Error(
                `Arquivo listado no index.json não encontrado: "${path}". ` +
                `O servidor devolveu HTML (index.html) ao invés de CSV. ` +
                `Verifique se o CSV existe em frontend/public/ com o MESMO nome do index.json.`
              );
            }

            if (!txt.includes(';')) {
              throw new Error(
                `O arquivo "${path}" não parece ser CSV com separador ';'. ` +
                `Confira se o arquivo está correto e se usa ';' como separador.`
              );
            }

            return txt;
          })
        );

        const rows = textos.flatMap((t) => parseCsvSemicolon(t));

        console.log('Arquivos CSV carregados:', arquivos);
        console.log('Total de linhas parseadas:', rows.length);
        console.log('Exemplo de linha parseada:', rows[0]);

        // Normalização de unidade/categorias
        const unidadeMap: Record<string, string> = {
          'esf dr paulo jarbas da silva': 'ESF Dr Paulo Jarbas',
        };

        const categoriaMap: Record<string, string> = {
          'procedimentos': 'Procedimento',
          'procedimento': 'Procedimento',
          'resumo de producao': 'Resumo',
          'resumo de produção': 'Resumo',
          'resumo': 'Resumo',
          'sexo': 'Sexo',
        };

        const normalizado: Dado[] = rows
          .filter((r) => r.unidade && r.mes_ref && (r.categoria || r.grupo) && r.item)
          .map((r) => {
            const unidadeKey = (r.unidade || '').toLowerCase();
            const unidade = unidadeMap[unidadeKey] ?? r.unidade;

            const catBruta = (r.categoria || r.grupo || '').toString();
            const catKey = catBruta
              .toLowerCase()
              .normalize('NFD')
              .replace(/[\u0300-\u036f]/g, '');

            const categoria = categoriaMap[catKey] ?? catBruta;

            let item = (r.item || '').toString();
            if (categoria === 'Resumo' && item.toLowerCase() === 'total') item = 'Total Atendimentos';

            return {
              unidade,
              mes: r.mes_ref,
              profissional: r.profissional || '',
              categoria,
              item,
              valor: Number((r.valor || '0').replace(',', '.')) || 0,
            };
          });

        console.log('Total normalizado:', normalizado.length);
        console.log('Unidades detectadas:', Array.from(new Set(normalizado.map((d) => d.unidade))));
        console.log('Meses detectados:', Array.from(new Set(normalizado.map((d) => d.mes))));

        setDados(normalizado);

        // Preenche automaticamente os selects com 1ª unidade/mês existentes
        const unidadesUnicas = Array.from(new Set(normalizado.map((d) => d.unidade))).sort();
        const mesesUnicos = Array.from(new Set(normalizado.map((d) => d.mes))).sort();

        if (!unidadeSelecionada && unidadesUnicas.length) setUnidadeSelecionada(unidadesUnicas[0]);
        if (!mesSelecionado && mesesUnicos.length) setMesSelecionado(mesesUnicos[0]);
      } catch (e: any) {
        setErro(e.message ?? 'Erro ao carregar dados');
      } finally {
        setCarregando(false);
      }
    }

    carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Unidades e meses vêm dos dados carregados (não fixos)
  const UNIDADES = useMemo(() => Array.from(new Set(dados.map((d) => d.unidade))).sort(), [dados]);

  const MESES = useMemo(() => {
    const meses = Array.from(new Set(dados.map((d) => d.mes))).sort();
    return meses.map((m) => ({ value: m, label: formatMes(m) }));
  }, [dados]);

  const dadosFiltrados = useMemo(() => {
    if (!unidadeSelecionada || !mesSelecionado) return [];
    return dados.filter((d) => d.unidade === unidadeSelecionada && d.mes === mesSelecionado);
  }, [dados, unidadeSelecionada, mesSelecionado]);

  const profissionaisUnicos = useMemo(() => {
    return Array.from(new Set(dadosFiltrados.map((d) => d.profissional).filter(Boolean)));
  }, [dadosFiltrados]);

  const profissionalLabel =
    profissionaisUnicos.length === 0
      ? '-'
      : profissionaisUnicos.length === 1
      ? profissionaisUnicos[0]
      : `Equipe (${profissionaisUnicos.length})`;

  const totalAtendimentos = useMemo(() => {
    return dadosFiltrados
      .filter((d) => d.categoria === 'Resumo' && d.item === 'Total Atendimentos')
      .reduce((acc, curr) => acc + curr.valor, 0);
  }, [dadosFiltrados]);

  // Tenta achar um item de pacientes no resumo. Se não existir no CSV, ficará 0.
  const totalPacientes = useMemo(() => {
    const candidatos = [
      'total pacientes',
      'total de pacientes',
      'pacientes atendidos',
      'total pacientes atendidos',
      'qtd de pacientes',
      'quantidade de pacientes',
    ];
    const achado = dadosFiltrados.find(
      (d) => d.categoria === 'Resumo' && candidatos.includes(d.item.toLowerCase())
    );
    return achado?.valor ?? 0;
  }, [dadosFiltrados]);

  const somaPorItem = (categoria: string) => {
    const itens: { [key: string]: number } = {};
    dadosFiltrados
      .filter((d) => d.categoria === categoria)
      .filter((d) => d.valor > 0)
      .filter((d) => !(categoria === 'Sexo' && ['total', 'indeterminado', 'não informado'].includes(d.item.toLowerCase())))
      .forEach((d) => {
        itens[d.item] = (itens[d.item] || 0) + d.valor;
      });
    return Object.keys(itens).map((key) => ({ name: key, value: itens[key] }));
  };

  const dadosGraficoSexo = useMemo(() => somaPorItem('Sexo'), [dadosFiltrados]);

  // Produção por período (da unidade selecionada)
  const dadosPorPeriodo = useMemo(() => {
    if (!unidadeSelecionada) return [];
    const map: Record<string, number> = {};
    dados
      .filter((d) => d.unidade === unidadeSelecionada)
      .filter((d) => d.categoria === 'Resumo' && d.item === 'Total Atendimentos')
      .forEach((d) => {
        map[d.mes] = (map[d.mes] || 0) + d.valor;
      });

    return Object.keys(map)
      .sort()
      .map((mes) => ({ mes, label: formatMes(mes), total: map[mes] }));
  }, [dados, unidadeSelecionada]);

  const procedimentos = useMemo(() => {
    return dadosFiltrados
      .filter((d) => d.categoria === 'Procedimento')
      .filter((d) => d.valor > 0);
  }, [dadosFiltrados]);

  function dadosIndicador(ind: Indicador) {
    const itens: Record<string, number> = {};
    procedimentos
      .filter((p) => indicadorPorProcedimento(p.item) === ind)
      .forEach((p) => {
        itens[p.item] = (itens[p.item] || 0) + p.valor;
      });

    return Object.keys(itens)
      .map((k) => ({ name: k, value: itens[k] }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 12);
  }

  const b1 = useMemo(() => dadosIndicador('B1'), [procedimentos]);
  const b2 = useMemo(() => dadosIndicador('B2'), [procedimentos]);
  const b3 = useMemo(() => dadosIndicador('B3'), [procedimentos]);
  const b4 = useMemo(() => dadosIndicador('B4'), [procedimentos]);
  const b5 = useMemo(() => dadosIndicador('B5'), [procedimentos]);
  const b6 = useMemo(() => dadosIndicador('B6'), [procedimentos]);

  const baixarCSV = () => {
    let csvContent = 'Unidade;Mês;Profissional;Categoria;Item;Valor\n';
    dadosFiltrados.forEach((row) => {
      csvContent += `${row.unidade};${row.mes};${row.profissional};${row.categoria};${row.item};${row.valor}\n`;
    });
    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Relatorio_${safeFilename(unidadeSelecionada)}_${safeFilename(mesSelecionado)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (carregando) return <div style={{ padding: 20 }}>Carregando dados...</div>;
  if (erro) return <div style={{ padding: 20, color: 'red' }}>Erro: {erro}</div>;

  return (
    <div
      style={{
        padding: '20px',
        fontFamily: 'Arial, sans-serif',
        minHeight: '100vh',
        backgroundImage: `url('/background.png')`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundRepeat: 'no-repeat',
      }}
    >
      {/* CABEÇALHO */}
      <header style={{ marginBottom: '22px', backgroundColor: 'white', padding: '15px 20px', borderRadius: '8px', boxShadow: '0 2px 4px rgba(0,0,0,0.1)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '25px' }}>
            <img src={logoCunha} alt="Prefeitura de Cunha" style={{ height: '97.5px', objectFit: 'contain' }} />
            <div>
              <h1 style={{ margin: 0, color: '#2c3e50', fontSize: '22px', fontWeight: '800' }}>DASHBOARD DE DESEMPENHO - ESBs Cunha SP</h1>
              <p style={{ margin: '4px 0 0', color: '#7f8c8d', fontSize: '13px', fontWeight: '500' }}>INDICADORES DE DESEMPENHO - PRODUÇÃO</p>
            </div>
          </div>

          {/* FILTROS */}
          <div style={{ display: 'flex', gap: '15px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <label style={{ fontSize: '11px', fontWeight: 'bold', color: '#95a5a6', marginBottom: '4px', textTransform: 'uppercase' }}>
                Unidade de Saúde Bucal
              </label>
              <select
                value={unidadeSelecionada}
                onChange={(e) => setUnidadeSelecionada(e.target.value)}
                style={{ padding: '10px', borderRadius: '6px', border: '1px solid #ddd', minWidth: '240px', backgroundColor: '#fff', fontSize: '14px', color: '#333' }}
              >
                <option value="">Selecione a Unidade...</option>
                {UNIDADES.map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <label style={{ fontSize: '11px', fontWeight: 'bold', color: '#95a5a6', marginBottom: '4px', textTransform: 'uppercase' }}>
                Mês Referência
              </label>
              <select
                value={mesSelecionado}
                onChange={(e) => setMesSelecionado(e.target.value)}
                style={{ padding: '10px', borderRadius: '6px', border: '1px solid #ddd', backgroundColor: '#fff', fontSize: '14px', color: '#333' }}
              >
                <option value="">Selecione o Mês...</option>
                {MESES.map((m) => (
                  <option key={m.value} value={m.value}>{m.label}</option>
                ))}
              </select>
            </div>

            {unidadeSelecionada && mesSelecionado && (
              <button
                onClick={baixarCSV}
                title="Baixar planilha formatada para Excel"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  backgroundColor: '#27ae60',
                  color: 'white',
                  border: 'none',
                  padding: '10px 18px',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontWeight: 'bold',
                  height: '39px',
                  boxShadow: '0 2px 5px rgba(39, 174, 96, 0.3)',
                }}
              >
                <Download size={18} /> Excel
              </button>
            )}
          </div>
        </div>
      </header>

      {/* TELA INICIAL */}
      {!unidadeSelecionada || !mesSelecionado ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '60vh', color: 'white', textAlign: 'center' }}>
          <div style={{ backgroundColor: '#fff', padding: '40px', borderRadius: '50%', marginBottom: '20px', boxShadow: '0 4px 10px rgba(0,0,0,0.05)' }}>
            <LayoutDashboard size={64} color="#3498db" />
          </div>
          <h2 style={{ color: 'white', marginBottom: '10px' }}>Painel Gerencial</h2>
          <p style={{ maxWidth: '420px', lineHeight: '1.5', color: 'white' }}>
            Selecione a <strong>Unidade</strong> e o <strong>Mês</strong> acima para carregar os indicadores.
          </p>
        </div>
      ) : totalAtendimentos === 0 ? (
        <div style={{ textAlign: 'center', padding: '50px', color: '#7f8c8d', backgroundColor: 'white', borderRadius: '8px', border: '1px dashed #ccc' }}>
          <h2>Nenhum dado encontrado.</h2>
          <p>Não há registros de produção para {unidadeSelecionada} neste mês.</p>
        </div>
      ) : (
        <>
          {/* KPIs */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '18px' }}>
            <CardResumo icone={<FileText size={24} />} titulo="Total Produção" valor={totalAtendimentos} cor="#3498db" />
            <CardResumo icone={<Users size={24} />} titulo="Total Pacientes" valor={totalPacientes} cor="#16a085" />
            <CardResumo icone={<Users size={24} />} titulo="Profissionais" valor={profissionalLabel} cor="#e74c3c" />
            <CardResumo icone={<Calendar size={24} />} titulo="Referência" valor={MESES.find((m) => m.value === mesSelecionado)?.label ?? mesSelecionado} cor="#f39c12" />
          </div>

          {/* TOP: 2 GRÁFICOS */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '18px', marginBottom: '18px' }}>
            {/* Sexo */}
            <div style={{ backgroundColor: 'white', padding: '18px', borderRadius: '8px', boxShadow: '0 2px 4px rgba(0,0,0,0.1)' }}>
              <h3 style={{ borderBottom: '1px solid #eee', paddingBottom: '12px', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '15px', color: '#2c3e50' }}>
                <Users size={20} color="#8884d8" /> Distribuição por Sexo
              </h3>
              <ResponsiveContainer width="100%" height={320}>
                <PieChart>
                  <Pie
                    data={dadosGraficoSexo}
                    cx="50%"
                    cy="50%"
                    innerRadius={70}
                    outerRadius={110}
                    paddingAngle={3}
                    dataKey="value"
                    label={({ name, percent }) => `${name} ${(((percent ?? 0) * 100)).toFixed(0)}%`}
                  >
                    {dadosGraficoSexo.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={CORES[index % CORES.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value) => [value, 'Qtd']} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>

            {/* Período */}
            <div style={{ backgroundColor: 'white', padding: '18px', borderRadius: '8px', boxShadow: '0 2px 4px rgba(0,0,0,0.1)' }}>
              <h3 style={{ borderBottom: '1px solid #eee', paddingBottom: '12px', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '15px', color: '#2c3e50' }}>
                <Activity size={20} color="#3498db" /> Produção por Período (Unidade)
              </h3>

              <ResponsiveContainer width="100%" height={320}>
                <LineChart data={dadosPorPeriodo} margin={{ top: 10, right: 20, left: 10, bottom: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="label" />
                  <YAxis />
                  <Tooltip formatter={(value) => [value, 'Total']} />
                  <Legend />
                  <Line type="monotone" dataKey="total" stroke="#3498db" strokeWidth={3} name="Total Produção" dot />
                </LineChart>
              </ResponsiveContainer>

              <div style={{ marginTop: 8, fontSize: 12, color: '#7f8c8d' }}>
                Este gráfico melhora conforme você adicionar CSVs de outros meses no <b>/index.json</b>.
              </div>
            </div>
          </div>

          {/* INDICADORES: 3 GRÁFICOS EM CIMA */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '18px', marginBottom: '18px' }}>
            <GraficoIndicador titulo={tituloIndicador('B1')} data={b1} />
            <GraficoIndicador titulo={tituloIndicador('B2')} data={b2} />
            <GraficoIndicador titulo={tituloIndicador('B3')} data={b3} />
          </div>

          {/* INDICADORES: 3 GRÁFICOS EM BAIXO */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '18px' }}>
            <GraficoIndicador titulo={tituloIndicador('B4')} data={b4} />
            <GraficoIndicador titulo={tituloIndicador('B5')} data={b5} />
            <GraficoIndicador titulo={tituloIndicador('B6')} data={b6} />
          </div>
        </>
      )}
    </div>
  );
}
