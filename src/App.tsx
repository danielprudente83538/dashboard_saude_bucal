import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import {
  PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, LabelList,
} from 'recharts';
import { FileText, Users, Calendar, Download, LayoutDashboard, Clock, User, Info } from 'lucide-react';

import logoCunha from './assets/logo_cunha.png';

// =========================================================
// EDIÇÃO DE TEXTO: Altere as explicações abaixo conforme desejar
// =========================================================
const DESCRICOES_INDICADORES = {
  B1: "Ações coletivas de escovação dental supervisionada. Mede a frequência de atividades educativas e preventivas em grupos.",
  B2: "Proporção de procedimentos preventivos (flúor, selante, profilaxia) em relação ao total de procedimentos realizados.",
  B3: "Proporção de exodontias (extrações) de dentes permanentes em relação ao total de procedimentos. O ideal é que este índice seja baixo.",
  B4: "Mede o acesso dos usuários à primeira consulta odontológica programática para início de tratamento.",
  B5: "Uso da técnica de Tratamento Restaurador Atraumático. Indicador de odontologia conservadora e minimamente invasiva.",
  B6: "Mede a resolutividade clínica através do percentual de tratamentos concluídos (altas) em relação às primeiras consultas.",
  GERAL: "Dados gerais de produção baseados nos registros do sistema de informação em saúde."
};

type Dado = {
  unidade: string; mes: string; profissional: string; categoria: string; item: string; valor: number;
};

// Componente de Tooltip para o Título
function TituloComInfo({ titulo, descricao }: { titulo: string, descricao: string }) {
  const [visivel, setVisivel] = useState(false);

  return (
    <div 
      style={{ display: 'flex', alignItems: 'center', gap: '8px', position: 'relative', marginBottom: '12px', borderBottom: '1px solid #eee', paddingBottom: '12px' }}
      onMouseEnter={() => setVisivel(true)}
      onMouseLeave={() => setVisivel(false)}
    >
      <h3 style={{ margin: 0, fontSize: '13px', color: '#2c3e50' }}>{titulo}</h3>
      <Info size={14} color="#3498db" style={{ cursor: 'help' }} />
      
      {visivel && (
        <div style={{
          position: 'absolute', top: '25px', left: '0', zIndex: 100,
          backgroundColor: '#2c3e50', color: 'white', padding: '12px',
          borderRadius: '6px', fontSize: '11px', width: '220px',
          boxShadow: '0 4px 10px rgba(0,0,0,0.3)', lineHeight: '1.4'
        }}>
          {descricao}
        </div>
      )}
    </div>
  );
}

function CardResumo({ icone, titulo, valor, cor }: { icone: ReactNode, titulo: string, valor: string | number, cor: string }) {
  return (
    <div style={{
        backgroundColor: 'white', padding: '22px', borderRadius: '8px',
        boxShadow: '0 2px 4px rgba(0,0,0,0.05)', display: 'flex',
        alignItems: 'center', gap: '18px', borderLeft: `5px solid ${cor}`
    }}>
      <div style={{ color: cor, backgroundColor: `${cor}15`, padding: '10px', borderRadius: '50%' }}>{icone}</div>
      <div>
        <h4 style={{ margin: 0, color: '#7f8c8d', fontSize: '11px', textTransform: 'uppercase' }}>{titulo}</h4>
        <span style={{ fontSize: '18px', fontWeight: 'bold', color: '#2c3e50', display: 'block', marginTop: '4px' }}>{valor}</span>
      </div>
    </div>
  );
}

const CORES = ['#3498db', '#e67e22', '#2ecc71', '#f1c40f', '#e74c3c', '#9b59b6'];

function normalizeHeader(h: string) {
  const base = h.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  const map: Record<string, string> = {
    unidade: 'unidade', mes: 'mes_ref', profissional: 'profissional', item: 'item', valor: 'valor', quantidade: 'valor'
  };
  return map[base] ?? base;
}

function parseCsvSemicolon(text: string): Record<string, string>[] {
  const clean = text.replace(/^\uFEFF/, '');
  const lines = clean.split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return [];
  const headers = lines[0].split(';').map(normalizeHeader);
  return lines.slice(1).map((line) => {
    const cols = line.split(';');
    const row: Record<string, string> = {};
    headers.forEach((h, i) => { row[h] = (cols[i] ?? '').trim(); });
    return row;
  });
}

function formatMes(mes: string) {
  const [yyyy, mm] = mes.split('-').map((x) => parseInt(x, 10));
  if (!yyyy || !mm) return mes;
  const nomes = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
  return `${nomes[mm - 1]}/${yyyy}`;
}

type IndicadorKey = 'B1' | 'B2' | 'B3' | 'B4' | 'B5' | 'B6';

function indicadorPorProcedimento(nome: string): IndicadorKey | 'OUTROS' {
  const n = (nome || '').toLowerCase();
  if (n.includes('escova') || n.includes('acao coletiva')) return 'B1';
  if (n.includes('profilax') || n.includes('fluor') || n.includes('selante')) return 'B2';
  if (n.includes('exodont') || n.includes('extrac')) return 'B3';
  if (n.includes('primeira consulta')) return 'B4';
  if (n.includes('art ') || n.includes('atraum')) return 'B5';
  if (n.includes('tratamento conclu') || n.includes('alta')) return 'B6';
  return 'OUTROS';
}

function GraficoIndicador({ titulo, data, indicadorKey }: { titulo: string, data: any[], indicadorKey: IndicadorKey }) {
  return (
    <div style={{ backgroundColor: 'white', padding: '18px', borderRadius: '8px', boxShadow: '0 2px 4px rgba(0,0,0,0.08)' }}>
      <TituloComInfo titulo={titulo} descricao={DESCRICOES_INDICADORES[indicadorKey]} />
      {data.length === 0 ? ( <div style={{ color: '#999', fontSize: 12 }}>Sem dados.</div> ) : (
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={data} layout="vertical" margin={{ right: 40 }}>
            <CartesianGrid strokeDasharray="3 3" horizontal={false} />
            <XAxis type="number" hide />
            <YAxis dataKey="name" type="category" width={140} tick={{ fontSize: 10 }} />
            <Tooltip />
            <Bar dataKey="value" fill="#3498db" barSize={15} radius={[0, 4, 4, 0]}>
               <LabelList dataKey="value" position="right" fontSize={11} fill="#555" offset={10} />
            </Bar>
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

  useEffect(() => {
    async function carregar() {
      try {
        const idxResp = await fetch('/index.json');
        const arquivos: string[] = await idxResp.json();
        const textos = await Promise.all(arquivos.map(async (path) => (await fetch(path)).text()));
        const rows = textos.flatMap((t) => parseCsvSemicolon(t));

        const normalizado = rows.map((r) => {
          let cat = r.categoria || '';
          let item = r.item || '';
          const itemBusca = item.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
          if (itemBusca.includes('atendimento - manha')) { cat = 'Turno'; item = 'Manhã'; }
          else if (itemBusca.includes('atendimento - tarde')) { cat = 'Turno'; item = 'Tarde'; }
          else if (itemBusca.includes('total')) { cat = 'Resumo'; item = 'Total Atendimentos'; }
          else if (cat.toLowerCase().includes('procedimento')) { cat = 'Procedimento'; }
          else if (cat.toLowerCase().includes('sexo')) { cat = 'Sexo'; }
          return { unidade: r.unidade, mes: r.mes_ref, profissional: r.profissional || '', categoria: cat, item, valor: Number((r.valor || '0').replace(',', '.')) || 0 };
        });

        setDados(normalizado);
        if (normalizado.length) {
          setUnidadeSelecionada(normalizado[0].unidade);
          setMesSelecionado(normalizado[0].mes);
        }
      } catch (e) { console.error(e); } finally { setCarregando(false); }
    }
    carregar();
  }, []);

  const dadosFiltrados = useMemo(() => dados.filter(d => d.unidade === unidadeSelecionada && d.mes === mesSelecionado), [dados, unidadeSelecionada, mesSelecionado]);

  const profLabel = useMemo(() => {
    const nomes = Array.from(new Set(dadosFiltrados.map(d => d.profissional).filter(n => n && n !== '-')));
    return nomes.length === 1 ? nomes[0] : nomes.length > 1 ? `Equipe (${nomes.length})` : "Não informado";
  }, [dadosFiltrados]);

  const totalProd = useMemo(() => dadosFiltrados.filter(d => d.categoria === 'Resumo' && d.item === 'Total Atendimentos').reduce((acc, curr) => acc + curr.valor, 0), [dadosFiltrados]);

  const getCatData = (cat: string) => {
    const itens: Record<string, number> = {};
    dadosFiltrados.filter(d => d.categoria === cat && d.valor > 0).forEach(d => { itens[d.item] = (itens[d.item] || 0) + d.valor; });
    return Object.keys(itens).map(k => ({ name: k, value: itens[k] }));
  };

  const getIndData = (key: IndicadorKey) => {
    const itens: Record<string, number> = {};
    dadosFiltrados.filter(d => d.categoria === 'Procedimento' && indicadorPorProcedimento(d.item) === key).forEach(p => { itens[p.item] = (itens[p.item] || 0) + p.valor; });
    return Object.keys(itens).map(k => ({ name: k, value: itens[k] })).sort((a,b) => b.value - a.value);
  };

  if (carregando) return <div style={{ padding: 40, textAlign: 'center' }}>Carregando...</div>;

  return (
    <div style={{ padding: '20px', fontFamily: 'sans-serif', minHeight: '100vh', backgroundImage: `url('/background.png')`, backgroundSize: 'cover' }}>
      <header style={{ marginBottom: '20px', backgroundColor: 'white', padding: '15px', borderRadius: '8px', boxShadow: '0 2px 4px rgba(0,0,0,0.1)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
          <img src={logoCunha} alt="Logo" style={{ height: '60px' }} />
          <div><h1 style={{ margin: 0, fontSize: '18px', color: '#2c3e50' }}>PRODUÇÃO ESBs CUNHA</h1></div>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          <select value={unidadeSelecionada} onChange={e => setUnidadeSelecionada(e.target.value)} style={{ padding: '6px' }}>
            {Array.from(new Set(dados.map(d => d.unidade))).sort().map(u => <option key={u} value={u}>{u}</option>)}
          </select>
          <select value={mesSelecionado} onChange={e => setMesSelecionado(e.target.value)} style={{ padding: '6px' }}>
            {Array.from(new Set(dados.map(d => d.mes))).sort().map(m => <option key={m} value={m}>{formatMes(m)}</option>)}
          </select>
        </div>
      </header>

      {totalProd > 0 && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '15px', marginBottom: '20px' }}>
            <CardResumo icone={<FileText size={20} />} titulo="Produção Total" valor={totalProd} cor="#3498db" />
            <CardResumo icone={<User size={20} />} titulo="Profissional" valor={profLabel} cor="#9b59b6" />
            <CardResumo icone={<Calendar size={20} />} titulo="Competência" valor={formatMes(mesSelecionado)} cor="#f39c12" />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '20px' }}>
            <div style={{ backgroundColor: 'white', padding: '15px', borderRadius: '8px' }}>
              <TituloComInfo titulo="Perfil por Sexo" descricao="Distribuição de atendimentos entre os sexos masculino e feminino." />
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie data={getCatData('Sexo')} cx="50%" cy="50%" innerRadius={50} outerRadius={80} dataKey="value" label={({ name, value }) => `${name}: ${value}`}>
                    {getCatData('Sexo').map((_, i) => <Cell key={i} fill={CORES[i % CORES.length]} />)}
                  </Pie>
                  <Tooltip /><Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div style={{ backgroundColor: 'white', padding: '15px', borderRadius: '8px' }}>
              <TituloComInfo titulo="Atendimento por Turno" descricao="Indica em qual período do dia a unidade teve maior volume de atendimentos." />
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={getCatData('Turno')} margin={{ top: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" /><YAxis /><Tooltip />
                  <Bar dataKey="value" fill="#e67e22" radius={[4, 4, 0, 0]} barSize={40}><LabelList dataKey="value" position="top" fontSize={11} /></Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '20px' }}>
            <GraficoIndicador titulo="B1 — Escovação" data={getIndData('B1')} indicadorKey="B1" />
            <GraficoIndicador titulo="B2 — Preventivos" data={getIndData('B2')} indicadorKey="B2" />
            <GraficoIndicador titulo="B3 — Exodontia" data={getIndData('B3')} indicadorKey="B3" />
            <GraficoIndicador titulo="B4 — 1ª Consulta" data={getIndData('B4')} indicadorKey="B4" />
            <GraficoIndicador titulo="B5 — ART" data={getIndData('B5')} indicadorKey="B5" />
            <GraficoIndicador titulo="B6 — Concluídos" data={getIndData('B6')} indicadorKey="B6" />
          </div>
        </>
      )}
    </div>
  );
}