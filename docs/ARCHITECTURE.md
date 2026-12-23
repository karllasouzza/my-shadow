# Arquitetura do Módulo Shared AI

## Visão Geral
O módulo shared AI é responsável pelo gerenciamento de modelos, carregamento e geração de texto.

## Componentes Principais

### Device Manager (`device.ts`)
- Detecta especificações do dispositivo
- Classifica tier (low/mid/high)
- Fornece configurações recomendadas
- Monitora pressão de memória

### Model Manager (`manager.ts`)
- Gerencia downloads de modelos
- Cache de modelos baixados
- Verificação de existência
- Removeção de modelos

### Text Engine (`text-generation/engine.ts`)
- Carrega e descarrega modelos
- Gera texto via streaming
- Gerencia estado do modelo
- Fila de carregamento para evitar race conditions
- Recuperação de OOM (Out of Memory): recarrega com contexto menor e tenta mais uma vez
- Chamadas de ferramentas (`tool-execution.ts`), como a busca na web

### Config (`text-generation/config.ts`)
- Cria a configuração a partir da memória livre no momento do carregamento
- Recusa modelos que não cabem na memória
- Valida a configuração

### Model Validator (`model-validator.ts`)
- Valida modelo antes de carregar
- Verifica memória disponível
- Retorna warnings para modelos grandes

### Loading Progress (`loading-progress.ts`)
- Rastreia progresso de carregamento
- Notifica listeners sobre mudanças de estágio

### Model Paths (`model-paths.ts`)
- Centraliza construção de paths
- Fornece utilitários para verificar existência

## Fluxo de Dados

1. **Detecção do Dispositivo**
   - `detectDevice()` → `DeviceProfile`

2. **Download do Modelo**
   - `downloadModelById()` → `Result<string>`

3. **Carregamento do Modelo**
   - `loadModel()` → `ModelLoadResult`

4. **Geração de Texto**
   - `getTextEngine().generate()` → `Result<CompletionOutput>`

## Diagrama de Componentes

```
┌─────────────────────────────────────────────────┐
│                  UI Layer                        │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────┐ │
│  │ModelSelector│  │ ChatScreen  │  │ModelsScreen│ │
│  └──────┬──────┘  └──────┬──────┘  └────┬────┘ │
└─────────┼────────────────┼──────────────┼───────┘
          │                │              │
          ▼                ▼              ▼
┌─────────────────────────────────────────────────┐
│              View Model Layer                    │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────┐ │
│  │useModelManager│ │  useChat    │  │useModels│ │
│  └──────┬──────┘  └──────┬──────┘  └────┬────┘ │
└─────────┼────────────────┼──────────────┼───────┘
          │                │              │
          ▼                ▼              ▼
┌─────────────────────────────────────────────────┐
│              Shared AI Layer                     │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────┐ │
│  │model-loader │  │ TextEngine  │  │ manager │ │
│  └──────┬──────┘  └──────┬──────┘  └────┬────┘ │
└─────────┼────────────────┼──────────────┼───────┘
          │                │              │
          ▼                ▼              ▼
┌─────────────────────────────────────────────────┐
│              Device Layer                        │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────┐ │
│  │   device    │  │   config    │  │model-paths│ │
│  └─────────────┘  └─────────────┘  └─────────┘ │
└─────────────────────────────────────────────────┘
```
