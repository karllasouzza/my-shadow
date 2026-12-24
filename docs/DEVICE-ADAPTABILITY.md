# Adaptabilidade do Dispositivo

## Sistema de Profiles

O sistema classifica dispositivos em três tiers:

### High Tier
- RAM: 8GB+
- CPU: 6+ cores
- GPU: Sim (Metal no iOS, OpenCL no Android)
- Config: n_ctx=4096, thinking habilitado
- Limite: 2 modelos concorrentes, maxContextWindow=8192

### Mid Tier
- RAM: 4-8GB
- CPU: 4+ cores
- Config: n_ctx=2048, thinking desabilitado
- Limite: 1 modelo concorrente, maxContextWindow=4096

### Low Tier
- RAM: <4GB
- CPU: <4 cores
- Config: n_ctx=1024, recursos reduzidos
- Limite: 1 modelo concorrente, maxContextWindow=2048

## Configurações por Tier

O motor de texto escolhe `n_ctx`, `n_batch` e o tipo de cache pela memória livre
no momento do carregamento (`calculateRamTier()`: menos de 4 GB, menos de 7 GB,
7 GB ou mais). A tabela abaixo é a recomendação pela categoria do aparelho
(`getRecommendedConfig()`), usada pelo validador de modelos.

| Config        | Low  | Mid  | High |
|---------------|------|------|------|
| n_ctx         | 1024 | 2048 | 4096 |
| n_batch       | 128  | 256  | 512  |
| n_threads     | 2    | 4    | 8    |
| n_gpu_layers  | 0    | 99   | 99   |
| thinking      | ❌   | ❌   | ✅   |
| flashAttention| ❌   | ✅   | ✅   |

## Detecção de CPU

O sistema estima os cores da CPU pelo modelo do aparelho (iOS) ou pela memória total (Android):

### iOS
- Aparelho de 64 bits → 6 cores
- Outros → 4 cores

### Android
- 8GB+ RAM → 8 cores
- 6GB+ RAM → 6 cores
- 4GB+ RAM → 4 cores
- <4GB RAM → 4 cores

## Buffer de Memória

O buffer dinâmico ajusta-se baseado na pressão de memória:

| Pressão | Multiplicador |
|---------|---------------|
| low     | 0.8           |
| medium  | 1.0           |
| high    | 1.3           |

Base do buffer:
- 8GB+ RAM → 0.8GB
- 6GB+ RAM → 1.0GB
- <6GB RAM → 1.5GB

## Como Adicionar Novo Tier

1. Definir thresholds em `calculateDeviceTier()`
2. Adicionar configurações em `getRecommendedConfig()`
3. Adicionar limites em `getDeviceLimits()`
4. Atualizar documentação
