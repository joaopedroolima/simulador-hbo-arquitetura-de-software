import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ShieldAlert, Server, Database, HardDrive, Activity, AlertTriangle, CheckCircle, Clock, Zap } from 'lucide-react';

/**
 * ============================================================================
 * NÚCLEO DA SIMULAÇÃO ARQUITETURAL (DOMÍNIO / BACKEND)
 * Implementação dos Design Patterns e Requisitos (RF001 a RF010)
 * ============================================================================
 */

// --- Design Pattern: Cache-Aside (RF006) ---
class DistributedCache {
  constructor() {
    this.store = new Map();
  }
  get(key) {
    return this.store.get(key);
  }
  set(key, value, ttl = 5000) {
    this.store.set(key, value);
    setTimeout(() => this.store.delete(key), ttl);
  }
  clear() {
    this.store.clear();
  }
}

// --- Design Pattern: Circuit Breaker (RF003) ---
class CircuitBreaker {
  constructor(failureThreshold = 3, resetTimeout = 5000) {
    this.state = 'CLOSED'; // CLOSED, OPEN, HALF-OPEN
    this.failureCount = 0;
    this.failureThreshold = failureThreshold;
    this.resetTimeout = resetTimeout;
    this.nextAttempt = null;
  }

  async execute(action, fallback) {
    if (this.state === 'OPEN') {
      if (Date.now() > this.nextAttempt) {
        this.state = 'HALF-OPEN';
      } else {
        return fallback();
      }
    }

    try {
      const result = await action();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      return fallback();
    }
  }

  onSuccess() {
    this.failureCount = 0;
    this.state = 'CLOSED';
  }

  onFailure() {
    this.failureCount++;
    if (this.failureCount >= this.failureThreshold) {
      this.state = 'OPEN';
      this.nextAttempt = Date.now() + this.resetTimeout;
    }
  }
}

// --- Microsserviço de Autenticação Central (Simulação de Banco de Dados) ---
class CentralAuthService {
  constructor() {
    this.currentLoad = 0;
    this.maxCapacity = 10; // Capacidade máxima antes de degradar
  }

  async validateCredentials(userId) {
    this.currentLoad++;
    return new Promise((resolve, reject) => {
      // Simula lentidão baseada na carga
      const latency = 100 + (this.currentLoad * 20); 
      
      setTimeout(() => {
        this.currentLoad--;
        // Simula falha se sobrecarregado (Thundering Herd sem proteção)
        if (this.currentLoad > this.maxCapacity) {
          reject(new Error("Database Connection Timeout"));
        } else {
          resolve({ status: 'success', token: `tk_${userId}_${Date.now()}` });
        }
      }, latency);
    });
  }
}

// --- Event Bus (Simulação Kafka - RF004) ---
class MessageQueue {
  constructor(onMessage) {
    this.onMessage = onMessage;
  }
  publish(topic, message) {
    // Processamento assíncrono
    setTimeout(() => this.onMessage(topic, message), 50);
  }
}

/**
 * ============================================================================
 * INTERFACE DO SIMULADOR (REACT)
 * ============================================================================
 */
export default function App() {
  const [logs, setLogs] = useState([]);
  const [metrics, setMetrics] = useState({ requests: 0, successes: 0, failures: 0, cacheHits: 0 });
  const [cbState, setCbState] = useState('CLOSED');
  const [isSimulating, setIsSimulating] = useState(false);
  const [activeConnections, setActiveConnections] = useState(0);

  // Instâncias da arquitetura
  const cacheRef = useRef(new DistributedCache());
  const circuitBreakerRef = useRef(new CircuitBreaker(3, 4000));
  const authServiceRef = useRef(new CentralAuthService());
  const kafkaRef = useRef(new MessageQueue((topic, msg) => {
    addLog(`[Kafka] Tópico ${topic}: ${msg.userId} logado.`, 'text-blue-400');
  }));

  const addLog = useCallback((message, color = 'text-gray-300') => {
    setLogs(prev => {
      const newLogs = [{ id: Date.now() + Math.random(), message, color }, ...prev];
      return newLogs.slice(0, 50); // Mantém apenas os últimos 50 logs
    });
  }, []);

  const updateCbState = useCallback(() => {
    if (circuitBreakerRef.current.state !== cbState) {
      setCbState(circuitBreakerRef.current.state);
    }
  }, [cbState]);

  useEffect(() => {
    const interval = setInterval(updateCbState, 500);
    return () => clearInterval(interval);
  }, [updateCbState]);

  // --- API Gateway / Edge Logic (RF001, RF005, RF007, RF009) ---
  const handleLoginRequest = async (userId) => {
    setMetrics(m => ({ ...m, requests: m.requests + 1 }));
    setActiveConnections(c => c + 1);

    // 1. Backpressure (RF005)
    if (activeConnections > 25) {
      addLog(`[Gateway] Rejeição rápida (Backpressure). Conexões: ${activeConnections}`, 'text-red-500');
      setMetrics(m => ({ ...m, failures: m.failures + 1 }));
      setActiveConnections(c => c - 1);
      return;
    }

    // 2. Edge Auth / Cache-Aside (RF001, RF006)
    const cachedToken = cacheRef.current.get(`sess_${userId}`);
    if (cachedToken) {
      addLog(`[Edge Cache] Hit para usuário ${userId}. Latência: ~5ms`, 'text-green-400');
      setMetrics(m => ({ ...m, successes: m.successes + 1, cacheHits: m.cacheHits + 1 }));
      setActiveConnections(c => c - 1);
      return;
    }

    // 3. Circuit Breaker para Serviço Central (RF003)
    const fallback = () => {
      addLog(`[Gateway] Circuit Breaker OPEN. Retornando resposta amigável para ${userId}.`, 'text-orange-400');
      setMetrics(m => ({ ...m, failures: m.failures + 1 }));
      return { status: 'fallback', message: 'Serviço instável, tente novamente.' };
    };

    const action = async () => {
      addLog(`[Central] Validando credenciais para ${userId}...`, 'text-gray-400');
      const response = await authServiceRef.current.validateCredentials(userId);
      return response;
    };

    const response = await circuitBreakerRef.current.execute(action, fallback);
    updateCbState();

    if (response.status === 'success') {
      addLog(`[Central] Autenticação OK para ${userId}. Criando sessão.`, 'text-green-500');
      cacheRef.current.set(`sess_${userId}`, response.token, 10000); // Salva no cache
      kafkaRef.current.publish('user_events', { userId, action: 'login' }); // Mensageria (RF004)
      setMetrics(m => ({ ...m, successes: m.successes + 1 }));
    }

    setActiveConnections(c => c - 1);
  };

  // --- Gatilhos de Simulação ---
  const triggerNormalTraffic = () => {
    setIsSimulating(true);
    let count = 0;
    const interval = setInterval(() => {
      handleLoginRequest(`user_${Math.floor(Math.random() * 100)}`);
      count++;
      if (count > 10) {
        clearInterval(interval);
        setIsSimulating(false);
      }
    }, 500);
  };

  const triggerThunderingHerd = () => {
    setIsSimulating(true);
    addLog(`!!! DETECTADO THUNDERING HERD (ESTREIA DA SÉRIE) !!!`, 'text-red-500 font-bold');
    
    // Dispara 50 requisições quase simultâneas
    for (let i = 0; i < 50; i++) {
      setTimeout(() => {
        // Alta chance de usuários repetidos tentarem acessar (colisão de cache)
        handleLoginRequest(`fan_${Math.floor(Math.random() * 20)}`); 
      }, Math.random() * 1000); // Distribuição em 1 segundo
    }

    setTimeout(() => setIsSimulating(false), 2000);
  };

  const resetSimulation = () => {
    setMetrics({ requests: 0, successes: 0, failures: 0, cacheHits: 0 });
    setLogs([]);
    circuitBreakerRef.current = new CircuitBreaker(3, 4000);
    cacheRef.current.clear();
    setCbState('CLOSED');
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 p-6 font-sans antialiased">
      <div className="max-w-6xl mx-auto space-y-8">
        
        {/* Cabeçalho */}
        <header className="flex flex-col md:flex-row md:items-center justify-between border-b border-slate-800/60 pb-6 gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-white tracking-tight">
              Arquitetura de Alta Disponibilidade
            </h1>
            <p className="text-slate-400 text-sm mt-1">Simulação de mitigação do Thundering Herd Problem</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button 
              onClick={triggerNormalTraffic} disabled={isSimulating}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-md transition-all text-sm font-medium disabled:opacity-50 shadow-sm"
            >
              Tráfego Normal
            </button>
            <button 
              onClick={triggerThunderingHerd} disabled={isSimulating}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-md transition-all text-sm font-medium disabled:opacity-50 flex items-center gap-2 shadow-sm"
            >
              <Zap size={16} /> Thundering Herd (Estreia)
            </button>
            <button 
              onClick={resetSimulation}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 rounded-md transition-all text-sm font-medium shadow-sm"
            >
              Resetar
            </button>
          </div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* Painel Esquerdo: Diagrama e Métricas */}
          <div className="lg:col-span-2 space-y-6">
            
            {/* Diagrama Arquitetural */}
            <div className="bg-slate-900/50 rounded-xl p-6 border border-slate-800 shadow-sm">
              <h2 className="text-sm font-medium text-slate-300 uppercase tracking-wider mb-8">
                Fluxo de Requisições
              </h2>
              
              <div className="flex flex-col md:flex-row items-center justify-between gap-4 py-4">
                {/* Cliente */}
                <div className="flex flex-col items-center">
                  <div className="bg-slate-800/80 p-4 rounded-full border border-slate-700 shadow-inner">
                    <Activity className={activeConnections > 0 ? "text-emerald-400 animate-pulse" : "text-slate-500"} />
                  </div>
                  <span className="text-xs mt-3 text-slate-400 font-medium">Clientes Web/App</span>
                </div>

                <div className="h-8 w-px md:h-px md:w-8 bg-slate-700/50"></div>

                {/* Gateway & Edge */}
                <div className="flex flex-col items-center relative">
                  <div className={`p-5 rounded-xl border flex items-center gap-3 transition-all duration-300 shadow-sm ${cbState === 'CLOSED' ? 'bg-emerald-900/10 border-emerald-500/30 text-emerald-400' : cbState === 'OPEN' ? 'bg-rose-900/10 border-rose-500/30 text-rose-400' : 'bg-amber-900/10 border-amber-500/30 text-amber-400'}`}>
                    {cbState === 'CLOSED' ? <CheckCircle size={22} /> : cbState === 'OPEN' ? <AlertTriangle size={22} /> : <Clock size={22} />}
                    <div className="text-left">
                      <div className="font-semibold text-sm text-slate-200">API Gateway</div>
                      <div className="text-[10px] uppercase tracking-wider opacity-80 mt-0.5">Circuit Breaker: {cbState}</div>
                    </div>
                  </div>
                </div>

                <div className="h-8 w-px md:h-px md:w-8 bg-slate-700/50"></div>

                {/* Camada de Dados/Serviços */}
                <div className="flex flex-col gap-3 w-full md:w-auto">
                  <div className="bg-slate-800/40 border border-slate-700/60 p-3.5 rounded-lg flex items-center gap-3 hover:bg-slate-800/60 transition-colors">
                    <div className="bg-blue-500/10 p-2 rounded-md">
                      <HardDrive className="text-blue-400" size={18} />
                    </div>
                    <div>
                      <div className="text-sm font-medium text-slate-200">Cache Distribuído</div>
                      <div className="text-xs text-slate-400">Redis (Edge)</div>
                    </div>
                  </div>
                  
                  <div className="bg-slate-800/40 border border-slate-700/60 p-3.5 rounded-lg flex items-center gap-3 hover:bg-slate-800/60 transition-colors">
                    <div className="bg-indigo-500/10 p-2 rounded-md">
                      <Server className="text-indigo-400" size={18} />
                    </div>
                    <div>
                      <div className="text-sm font-medium text-slate-200">Auth Service</div>
                      <div className="text-xs text-slate-400">Backend Central</div>
                    </div>
                  </div>
                  
                  <div className="bg-slate-800/40 border border-slate-700/60 p-3.5 rounded-lg flex items-center gap-3 hover:bg-slate-800/60 transition-colors">
                    <div className="bg-purple-500/10 p-2 rounded-md">
                      <Database className="text-purple-400" size={18} />
                    </div>
                    <div>
                      <div className="text-sm font-medium text-slate-200">Mensageria</div>
                      <div className="text-xs text-slate-400">Kafka Fila</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Métricas */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-slate-900/50 border border-slate-800 p-5 rounded-xl shadow-sm flex flex-col justify-between">
                <div className="text-slate-400 text-[11px] font-semibold tracking-wider uppercase mb-2">Total Reqs</div>
                <div className="text-3xl font-light text-slate-100">{metrics.requests}</div>
              </div>
              <div className="bg-slate-900/50 border border-slate-800 p-5 rounded-xl shadow-sm flex flex-col justify-between">
                <div className="text-emerald-500/80 text-[11px] font-semibold tracking-wider uppercase mb-2">Sucesso</div>
                <div className="text-3xl font-light text-slate-100">{metrics.successes}</div>
              </div>
              <div className="bg-slate-900/50 border border-slate-800 p-5 rounded-xl shadow-sm flex flex-col justify-between">
                <div className="text-rose-500/80 text-[11px] font-semibold tracking-wider uppercase mb-2">Falhas / Fallback</div>
                <div className="text-3xl font-light text-slate-100">{metrics.failures}</div>
              </div>
              <div className="bg-slate-900/50 border border-slate-800 p-5 rounded-xl shadow-sm flex flex-col justify-between">
                <div className="text-blue-400/80 text-[11px] font-semibold tracking-wider uppercase mb-2">Cache Hits</div>
                <div className="text-3xl font-light text-slate-100">{metrics.cacheHits}</div>
              </div>
            </div>
          </div>

          {/* Painel Direito: Logs ao Vivo */}
          <div className="bg-[#0f1115] border border-slate-800 rounded-xl flex flex-col h-[520px] shadow-lg overflow-hidden">
            <div className="p-4 border-b border-slate-800/80 bg-slate-900/40 flex items-center gap-2">
              <ShieldAlert size={16} className="text-slate-400" />
              <h2 className="text-xs font-semibold text-slate-300 uppercase tracking-wider">Monitoramento de Logs</h2>
            </div>
            <div className="p-4 flex-1 overflow-y-auto font-mono text-[12px] leading-relaxed space-y-1.5">
              {logs.length === 0 ? (
                <div className="text-slate-600 italic text-center mt-10">Aguardando tráfego na rede...</div>
              ) : (
                logs.map((log) => (
                  <div key={log.id} className={`${log.color} break-words opacity-90 hover:opacity-100 transition-opacity`}>
                    <span className="text-slate-600 mr-2">[{new Date().toLocaleTimeString([], {hour12: false, second: '2-digit'})}]</span>
                    {log.message}
                  </div>
                ))
              )}
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}