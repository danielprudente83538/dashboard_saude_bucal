import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import {
  PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, LabelList,
} from 'recharts';
import { FileText, Users, Calendar, LayoutDashboard, Clock, User, Info } from 'lucide-react';

import logoCunha from './assets/logo_cunha.png';

// 1. EXPLICAÇÕES DOS INDICADORES
const DESCRICOES: Record<string, string> = {
  B1: "Ações coletivas de escovação dental supervisionada.",
  B2: "Proporção de procedimentos preventivos realizados.",
  B3: "Proporção de exodontias (extrações) de dentes permanentes.",
  B4: "Acesso à primeira consulta odontológica programática.",
  B5: "Uso da técnica de Tratamento Restaurador Atraumático (ART).",
  B6: "Percentual de tratamentos concluídos em relação às 1ª consultas.",
  Turno: "Distribuição da produção entre os períodos da manhã e tarde."
};

type Dado = {
  unidade: string; mes: string; profissional: string; categoria: string; item: string; valor: number;
};

// 2. COMPONENTE DE TÍTULO COM TOOLTIP
function TituloInfo({ titulo, texto }: { titulo: string; texto: string }) {
  const [show, setShow] = useState(false);
  return (
    <div 
      style={{ display: 'flex', alignItems: 'center', gap: '8px', position: 'relative', marginBottom: '12px', borderBottom: '1px solid #eee', paddingBottom: '10px' }}
      onMouseEnter={() => setShow(true)} onMouseLeave={() => setShow(false)}
    >
      <h3 style={{ margin: 0, fontSize: '13px', color: '#2c3e50' }}>{titulo}</h3>
      <Info size={14} color="#3498db" style={{ cursor: 'help' }} />
      {show && (
        <div style={{
          position: 'absolute', top: '25px', left: '0', zIndex: 100, backgroundColor: '#2c3e50',
          color: 'white', padding: '10px', borderRadius: '6px', fontSize: '11px', width: '200px', lineHeight: '1.4'
        }}>
          {texto}
        </div>
      )}
    </div>
  );
}

const CORES = ['#3498db', '#e67e22', '#2ecc71', '#f1c40f', '#e74c3c', '#9b59b6'];

function normalizeHeader(h: string) {
  const base = h.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  const map: Record<string, string> = { unidade: 'unidade', mes: 'mes_ref', profissional: 'profissional', valor: 'valor', quantidade: 'valor' };
  return map[base] ?? base;
}

function parseCsv(text: string): Record<string, string>[] {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return [];
  const headers = lines[0].split(';').map(normalizeHeader);
  return lines.slice(1).map(line => {
    const cols = line.split(';');
    const row: Record<string, string> = {};
    headers.forEach((h, i) => { row[h] = (cols[i] ?? '').trim(); });
    return row;
  });
}

export default function App() {
  const [unidade, setUnidade] = useState('');
  const [mes, setMes] = useState('');
  const [dados, setDados] = useState<Dado[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function init() {
      try {
        const idx = await (await fetch('/index.json')).json();
        const texts = await Promise.all(idx.map(async (p: string) => (await fetch(p)).text()));
        const rows = texts.flatMap(t => parseCsv(t));
        const normalized = rows.map(r => {
          let cat = r.categoria || '';
          let it = r.item || '';
          const b = it.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
          if (b.includes('manha')) { cat = 'Turno'; it = 'Manhã'; }
          else if (b.includes('tarde')) { cat = 'Turno'; it = 'Tarde'; }
          else if (it.toLowerCase().includes('total')) { cat = 'Resumo'; it = 'Total Atendimentos'; }
          else if (cat.toLowerCase().includes('procedimento')) { cat = 'Procedimento'; }
          else if (cat.toLowerCase().includes('sexo')) { cat = 'Sexo'; }
          return { unidade: r.unidade, mes: r.mes_ref, profissional: r.profissional || '', categoria: cat, item: it, valor: Number((r.valor || '0').replace(',', '.')) || 0 };
        });
        setDados(normalized);
        if (normalized.length) { setUnidade(normalized[0].unidade); setMes(normalized[0].mes); }
      } catch (e) { console.error(e); } finally { setLoading(false); }
    }
    init();
  }, []);

  const filtered = useMemo(() => dados.filter(d => d.unidade === unidade && d.mes === mes), [dados, unidade, mes]);

  const prof = useMemo(() => {
    const n = Array.from(new Set(filtered.map(d => d.profissional).filter(v => v && v !== '-')));
    return n.length === 1 ? n[0] : n.length > 1 ? `Equipe (${n.length})` : "Não informado";
  }, [filtered]);

  const getChartData = (cat: string) => {
    const res: Record<string, number> = {};
    filtered.filter(d => d.categoria === cat && d.valor > 0).forEach(d => { res[d.item] = (res[d.item] || 0) + d.valor; });
    return Object.keys(res).map(k => ({ name: k, value: res[k] }));
  };

  const getIndData = (key: string) => {
    const res: Record<string, number> = {};
    const map: Record<string, string[]> = {
      B1: ['escova', 'acao coletiva'], B2: ['profilax', 'fluor', 'selante'], B3: ['exodont', 'extrac'],
      B4: ['primeira consulta'], B5: ['art ', 'atraum'], B6: ['tratamento conclu', 'alta']
    };
    filtered.filter(d => d.categoria === 'Procedimento').forEach(p => {
      const match = map[key].some(term => p.item.toLowerCase().includes(term));
      if (match) res[p.item] = (res[p.item] || 0) + p.valor;
    });
    return Object.keys(res).map(k => ({ name: k, value: res[k] })).sort((a,b) => b.value - a.value);
  };

  if (loading) return <div style={{ padding: 50, textAlign: 'center' }}>Carregando...</div>;

  const total = filtered.find(d => d.item === 'Total Atendimentos')?.valor || 0;

  return (
    <div style={{ padding: '20px', minHeight: '100vh', backgroundImage: `url('/background.png')`, backgroundSize: 'cover' }}>
      <header style={{ marginBottom: '20px', backgroundColor: 'white', padding: '15px', borderRadius: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', boxShadow: '0 2px 4px rgba(0,0,0,0.1)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
          <img src={logoCunha} alt="Logo" style={{ height: '60px' }} />
          <h1 style={{ fontSize: '18px', color: '#2c3e50' }}>DASHBOARD CUNHA</h1>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          <select value={unidade} onChange={e => setUnidade(e.target.value)}>{Array.from(new Set(dados.map(d => d.unidade))).sort().map(u => <option key={u}>{u}</option>)}</select>
          <select value={mes} onChange={e => setMes(e.target.value)}>{Array.from(new Set(dados.map(d => d.mes))).sort().map(m => <option key={m} value={m}>{m}</option>)}</select>
        </div>
      </header>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '15px', marginBottom: '20px' }}>
        <CardResumo icone={<FileText size={20} />} titulo="Produção" valor={total} cor="#3498db" />
        <CardResumo icone={<User size={20} />} titulo="Profissional" valor={prof} cor="#9b59b6" />
        <CardResumo icone={<Calendar size={20} />} titulo="Mês" valor={mes} cor="#f39c12" />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '20px' }}>
        <div style={{ backgroundColor: 'white', padding: '15px', borderRadius: '8px' }}>
          <TituloInfo titulo="Perfil por Sexo" texto="Divisão entre Masculino e Feminino." />
          <ResponsiveContainer width="100%" height={250}>
            <PieChart><Pie data={getChartData('Sexo')} cx="50%" cy="50%" innerRadius={50} outerRadius={80} dataKey="value" label>{getChartData('Sexo').map((_, i) => <Cell key={i} fill={CORES[i % CORES.length]} />)}</Pie><Tooltip /><Legend /></PieChart>
          </ResponsiveContainer>
        </div>
        <div style={{ backgroundColor: 'white', padding: '15px', borderRadius: '8px' }}>
          <TituloInfo titulo="Turno" texto={DESCRICOES.Turno} />
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={getChartData('Turno')} margin={{ top: 20 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" /><YAxis /><Tooltip />
              <Bar dataKey="value" fill="#e67e22" radius={[4, 4, 0, 0]} barSize={50}><LabelList dataKey="value" position="top" /></Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '20px' }}>
        {['B1','B2','B3','B4','B5','B6'].map(k => (
          <div key={k} style={{ backgroundColor: 'white', padding: '15px', borderRadius: '8px' }}>
            <TituloInfo titulo={`${k} — Indicador`} texto={DESCRICOES[k]} />
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={getIndData(k)} layout="vertical" margin={{ right: 40 }}>
                <XAxis type="number" hide /><YAxis dataKey="name" type="category" width={120} tick={{ fontSize: 9 }} />
                <Tooltip /><Bar dataKey="value" fill="#3498db" barSize={12}><LabelList dataKey="value" position="right" fontSize={10} /></Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        ))}
      </div>
    </div>
  );
}

function CardResumo({ icone, titulo, valor, cor }: { icone: ReactNode, titulo: string, valor: string | number, cor: string }) {
  return (
    <div style={{ backgroundColor: 'white', padding: '20px', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '15px', borderLeft: `5px solid ${cor}`, boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
      <div style={{ color: cor }}>{icone}</div>
      <div>
        <div style={{ fontSize: '11px', color: '#7f8c8d' }}>{titulo}</div>
        <div style={{ fontSize: '16px', fontWeight: 'bold' }}>{valor}</div>
      </div>
    </div>
  );
}