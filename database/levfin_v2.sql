-- ============================================================================
-- LevFin V2 - Esquema de Banco de Dados (MySQL 8+ / MariaDB)
-- Arquitetura: Multi-tenant (Root -> Empresa -> Usuário)
-- Conformidade: Rastreabilidade e auditoria de alterações (LGPD)
-- ============================================================================

CREATE DATABASE IF NOT EXISTS `levfin_v2`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `levfin_v2`;

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- ----------------------------------------------------------------------------
-- Tabela: empresas (multi-tenant)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `empresas` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `razao_social` VARCHAR(255) NOT NULL,
  `nome_fantasia` VARCHAR(255) NULL,
  `tipo` ENUM('fisica', 'juridica') NOT NULL DEFAULT 'juridica',
  `cnpj_cpf` VARCHAR(20) NOT NULL,
  `email` VARCHAR(255) NOT NULL,
  `telefone` VARCHAR(30) NULL,
  `endereco` TEXT NULL,
  `cidade` VARCHAR(100) NULL,
  `uf` CHAR(2) NULL,
  `cep` VARCHAR(15) NULL,
  `plano_armazenamento_mb` BIGINT UNSIGNED NOT NULL DEFAULT 10240,
  `armazenamento_utilizado_mb` BIGINT UNSIGNED NOT NULL DEFAULT 0,
  `status` ENUM('ativo', 'inativo', 'suspenso') NOT NULL DEFAULT 'ativo',
  `criado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `atualizado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `criado_por` INT UNSIGNED NULL,
  UNIQUE KEY `uk_empresa_cnpj_cpf` (`cnpj_cpf`),
  KEY `idx_empresa_status` (`status`),
  KEY `idx_empresa_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Tabela: usuarios
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `usuarios` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `empresa_id` INT UNSIGNED NULL DEFAULT NULL,
  `nome` VARCHAR(255) NOT NULL,
  `email` VARCHAR(255) NOT NULL,
  `senha_hash` VARCHAR(255) NOT NULL,
  `cargo` VARCHAR(100) NULL,
  `nivel` ENUM('root', 'admin', 'funcionario') NOT NULL DEFAULT 'funcionario',
  `status` ENUM('ativo', 'inativo', 'bloqueado') NOT NULL DEFAULT 'ativo',
  `ultimo_acesso` TIMESTAMP NULL DEFAULT NULL,
  `criado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `atualizado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `criado_por` INT UNSIGNED NULL,
  UNIQUE KEY `uk_usuario_empresa_email` (`empresa_id`, `email`),
  KEY `idx_usuario_empresa` (`empresa_id`),
  KEY `idx_usuario_nivel` (`nivel`),
  KEY `idx_usuario_status` (`status`),
  KEY `idx_usuario_email` (`email`),
  CONSTRAINT `fk_usuario_empresa`
    FOREIGN KEY (`empresa_id`) REFERENCES `empresas` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_usuario_criado_por`
    FOREIGN KEY (`criado_por`) REFERENCES `usuarios` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Tabela: modulos
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `modulos` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `codigo` VARCHAR(50) NOT NULL,
  `nome` VARCHAR(100) NOT NULL,
  `icone` VARCHAR(50) NULL,
  `ativo` TINYINT(1) NOT NULL DEFAULT 1,
  `criado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `uk_modulo_codigo` (`codigo`),
  KEY `idx_modulo_ativo` (`ativo`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Tabela: permissoes
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `permissoes` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `modulo_id` INT UNSIGNED NOT NULL,
  `codigo` VARCHAR(50) NOT NULL,
  `nome` VARCHAR(100) NOT NULL,
  `descricao` VARCHAR(255) NULL,
  UNIQUE KEY `uk_permissao_modulo_codigo` (`modulo_id`, `codigo`),
  KEY `idx_permissao_modulo` (`modulo_id`),
  CONSTRAINT `fk_permissao_modulo`
    FOREIGN KEY (`modulo_id`) REFERENCES `modulos` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Tabela: usuario_permissoes
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `usuario_permissoes` (
  `usuario_id` INT UNSIGNED NOT NULL,
  `permissao_id` INT UNSIGNED NOT NULL,
  `permitido` TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`usuario_id`, `permissao_id`),
  CONSTRAINT `fk_up_usuario`
    FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_up_permissao`
    FOREIGN KEY (`permissao_id`) REFERENCES `permissoes` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Tabela: plano_contas
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `plano_contas` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `empresa_id` INT UNSIGNED NOT NULL,
  `codigo` VARCHAR(20) NOT NULL,
  `nome` VARCHAR(150) NOT NULL,
  `tipo` ENUM('receita', 'despesa') NOT NULL,
  `status` ENUM('ativo', 'inativo') NOT NULL DEFAULT 'ativo',
  `criado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `uk_plano_empresa_codigo` (`empresa_id`, `codigo`),
  KEY `idx_plano_empresa` (`empresa_id`),
  KEY `idx_plano_tipo` (`tipo`),
  CONSTRAINT `fk_plano_empresa`
    FOREIGN KEY (`empresa_id`) REFERENCES `empresas` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Tabela: centro_custo
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `centro_custo` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `empresa_id` INT UNSIGNED NOT NULL,
  `codigo` VARCHAR(20) NOT NULL,
  `nome` VARCHAR(150) NOT NULL,
  `status` ENUM('ativo', 'inativo') NOT NULL DEFAULT 'ativo',
  `criado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `uk_centro_empresa_codigo` (`empresa_id`, `codigo`),
  KEY `idx_centro_empresa` (`empresa_id`),
  CONSTRAINT `fk_centro_empresa`
    FOREIGN KEY (`empresa_id`) REFERENCES `empresas` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Tabela: correntista
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `correntista` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `empresa_id` INT UNSIGNED NOT NULL,
  `nome` VARCHAR(255) NOT NULL,
  `tipo` ENUM('fisica', 'juridica') NOT NULL DEFAULT 'fisica',
  `documento` VARCHAR(20) NULL,
  `email` VARCHAR(255) NULL,
  `telefone` VARCHAR(30) NULL,
  `status` ENUM('ativo', 'inativo') NOT NULL DEFAULT 'ativo',
  `criado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY `idx_correntista_empresa` (`empresa_id`),
  KEY `idx_correntista_nome` (`nome`),
  CONSTRAINT `fk_correntista_empresa`
    FOREIGN KEY (`empresa_id`) REFERENCES `empresas` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Tabela: conta_corrente
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `conta_corrente` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `empresa_id` INT UNSIGNED NOT NULL,
  `nome` VARCHAR(150) NOT NULL,
  `banco` VARCHAR(100) NULL,
  `agencia` VARCHAR(20) NULL,
  `conta` VARCHAR(30) NULL,
  `saldo_inicial` DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
  `saldo_atual` DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
  `status` ENUM('ativo', 'inativo') NOT NULL DEFAULT 'ativo',
  `criado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `atualizado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_conta_empresa` (`empresa_id`),
  KEY `idx_conta_status` (`status`),
  CONSTRAINT `fk_conta_empresa`
    FOREIGN KEY (`empresa_id`) REFERENCES `empresas` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Tabela: fornecedor
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `fornecedor` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `empresa_id` INT UNSIGNED NOT NULL,
  `nome` VARCHAR(255) NOT NULL,
  `documento` VARCHAR(20) NULL,
  `email` VARCHAR(255) NULL,
  `telefone` VARCHAR(30) NULL,
  `endereco` TEXT NULL,
  `status` ENUM('ativo', 'inativo') NOT NULL DEFAULT 'ativo',
  `criado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY `idx_fornecedor_empresa` (`empresa_id`),
  KEY `idx_fornecedor_nome` (`nome`),
  CONSTRAINT `fk_fornecedor_empresa`
    FOREIGN KEY (`empresa_id`) REFERENCES `empresas` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Tabela: cliente
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `cliente` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `empresa_id` INT UNSIGNED NOT NULL,
  `nome` VARCHAR(255) NOT NULL,
  `documento` VARCHAR(20) NULL,
  `email` VARCHAR(255) NULL,
  `telefone` VARCHAR(30) NULL,
  `endereco` TEXT NULL,
  `status` ENUM('ativo', 'inativo') NOT NULL DEFAULT 'ativo',
  `criado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY `idx_cliente_empresa` (`empresa_id`),
  KEY `idx_cliente_nome` (`nome`),
  CONSTRAINT `fk_cliente_empresa`
    FOREIGN KEY (`empresa_id`) REFERENCES `empresas` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Tabela: tipo_documento
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `tipo_documento` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `empresa_id` INT UNSIGNED NOT NULL,
  `nome` VARCHAR(100) NOT NULL,
  `status` ENUM('ativo', 'inativo') NOT NULL DEFAULT 'ativo',
  KEY `idx_tipo_doc_empresa` (`empresa_id`),
  CONSTRAINT `fk_tipo_doc_empresa`
    FOREIGN KEY (`empresa_id`) REFERENCES `empresas` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Tabela: agrupamento
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `agrupamento` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `empresa_id` INT UNSIGNED NOT NULL,
  `nome` VARCHAR(100) NOT NULL,
  `status` ENUM('ativo', 'inativo') NOT NULL DEFAULT 'ativo',
  KEY `idx_agrupamento_empresa` (`empresa_id`),
  CONSTRAINT `fk_agrupamento_empresa`
    FOREIGN KEY (`empresa_id`) REFERENCES `empresas` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Tabela: situacao_pagamento
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `situacao_pagamento` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `empresa_id` INT UNSIGNED NULL DEFAULT NULL,
  `nome` VARCHAR(50) NOT NULL,
  `cor` VARCHAR(20) NOT NULL DEFAULT '#6c757d',
  `descricao` VARCHAR(255) NULL,
  `sistema` TINYINT(1) NOT NULL DEFAULT 0,
  `ativo` TINYINT(1) NOT NULL DEFAULT 1,
  KEY `idx_situacao_empresa` (`empresa_id`),
  KEY `idx_situacao_ativo` (`ativo`),
  CONSTRAINT `fk_situacao_empresa`
    FOREIGN KEY (`empresa_id`) REFERENCES `empresas` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Tabela: fatura_cartao
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `fatura_cartao` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `empresa_id` INT UNSIGNED NOT NULL,
  `usuario_id` INT UNSIGNED NOT NULL,
  `cartao_nome` VARCHAR(150) NOT NULL,
  `fatura_referencia` VARCHAR(20) NOT NULL,
  `vencimento` DATE NOT NULL,
  `valor_total` DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
  `status` ENUM('aberta', 'paga', 'vencida') NOT NULL DEFAULT 'aberta',
  `fechada_em` TIMESTAMP NULL DEFAULT NULL,
  `criado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `atualizado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_fatura_empresa` (`empresa_id`),
  KEY `idx_fatura_referencia` (`fatura_referencia`),
  KEY `idx_fatura_vencimento` (`vencimento`),
  KEY `idx_fatura_status` (`status`),
  CONSTRAINT `fk_fatura_empresa`
    FOREIGN KEY (`empresa_id`) REFERENCES `empresas` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_fatura_usuario`
    FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Tabela: lancamentos
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `lancamentos` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `empresa_id` INT UNSIGNED NOT NULL,
  `usuario_id` INT UNSIGNED NOT NULL,
  `tipo` ENUM('pagar', 'receber', 'transferencia') NOT NULL,
  `situacao_id` INT UNSIGNED NOT NULL,
  `vencimento` DATE NOT NULL,
  `fornecedor_cliente_id` INT UNSIGNED NULL,
  `fornecedor_cliente_tipo` ENUM('fornecedor', 'cliente') NULL DEFAULT NULL,
  `detalhes` TEXT NULL,
  `valor` DECIMAL(15, 2) NOT NULL,
  `correntista_id` INT UNSIGNED NULL,
  `conta_corrente_id` INT UNSIGNED NULL,
  `plano_conta_id` INT UNSIGNED NULL,
  `centro_custo_id` INT UNSIGNED NULL,
  `anexo` ENUM('sim', 'nao') NOT NULL DEFAULT 'nao',
  `numero_documento` VARCHAR(50) NULL,
  `dt_pagamento` DATE NULL,
  `vlr_pago` DECIMAL(15, 2) NULL,
  `criado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `atualizado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `emitido_em` DATE NULL,
  `parcela_atual` INT UNSIGNED NOT NULL DEFAULT 1,
  `total_parcelas` INT UNSIGNED NOT NULL DEFAULT 1,
  `parcela_referencia` VARCHAR(20) NOT NULL DEFAULT '1/1',
  `fatura_cartao_id` INT UNSIGNED NULL DEFAULT NULL,
  `tipo_documento_id` INT UNSIGNED NULL,
  `agrupamento_id` INT UNSIGNED NULL,
  KEY `idx_lanc_empresa` (`empresa_id`),
  KEY `idx_lanc_usuario` (`usuario_id`),
  KEY `idx_lanc_situacao` (`situacao_id`),
  KEY `idx_lanc_vencimento` (`vencimento`),
  KEY `idx_lanc_tipo` (`tipo`),
  KEY `idx_lanc_parcela` (`parcela_atual`, `total_parcelas`),
  KEY `idx_lanc_fatura` (`fatura_cartao_id`),
  KEY `idx_lanc_empresa_tipo_venc` (`empresa_id`, `tipo`, `vencimento`),
  KEY `idx_lanc_fornecedor_cliente` (`fornecedor_cliente_tipo`, `fornecedor_cliente_id`),
  CONSTRAINT `fk_lanc_empresa`
    FOREIGN KEY (`empresa_id`) REFERENCES `empresas` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_lanc_usuario`
    FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_lanc_situacao`
    FOREIGN KEY (`situacao_id`) REFERENCES `situacao_pagamento` (`id`),
  CONSTRAINT `fk_lanc_correntista`
    FOREIGN KEY (`correntista_id`) REFERENCES `correntista` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_lanc_conta_corrente`
    FOREIGN KEY (`conta_corrente_id`) REFERENCES `conta_corrente` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_lanc_plano_conta`
    FOREIGN KEY (`plano_conta_id`) REFERENCES `plano_contas` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_lanc_centro_custo`
    FOREIGN KEY (`centro_custo_id`) REFERENCES `centro_custo` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_lanc_fatura`
    FOREIGN KEY (`fatura_cartao_id`) REFERENCES `fatura_cartao` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_lanc_tipo_doc`
    FOREIGN KEY (`tipo_documento_id`) REFERENCES `tipo_documento` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_lanc_agrupamento`
    FOREIGN KEY (`agrupamento_id`) REFERENCES `agrupamento` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Tabela: fatura_lancamento
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `fatura_lancamento` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `fatura_id` INT UNSIGNED NOT NULL,
  `lancamento_id` INT UNSIGNED NOT NULL,
  `criado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `uk_fatura_lancamento` (`fatura_id`, `lancamento_id`),
  KEY `idx_fl_lancamento` (`lancamento_id`),
  CONSTRAINT `fk_fl_fatura`
    FOREIGN KEY (`fatura_id`) REFERENCES `fatura_cartao` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_fl_lancamento`
    FOREIGN KEY (`lancamento_id`) REFERENCES `lancamentos` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Tabela: auditoria
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `auditoria` (
  `id` BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `empresa_id` INT UNSIGNED NULL DEFAULT NULL,
  `usuario_id` INT UNSIGNED NULL DEFAULT NULL,
  `acao` VARCHAR(100) NOT NULL,
  `modulo` VARCHAR(100) NOT NULL,
  `registro_id` VARCHAR(100) NULL,
  `detalhes_json` JSON NULL,
  `ip_address` VARCHAR(45) NULL,
  `criado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY `idx_auditoria_empresa` (`empresa_id`),
  KEY `idx_auditoria_usuario` (`usuario_id`),
  KEY `idx_auditoria_modulo_acao` (`modulo`, `acao`),
  KEY `idx_auditoria_criado_em` (`criado_em`),
  CONSTRAINT `fk_auditoria_empresa`
    FOREIGN KEY (`empresa_id`) REFERENCES `empresas` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_auditoria_usuario`
    FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;