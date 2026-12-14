# Muse Desktop Qin

Aplicativo de companhia para desktop baseado no [Muse Desktop Pet](https://github.com/bayuewind/Muse-desktop-pet), com interface em português e avatar animado Qin. É um projeto não oficial, independente da Meta. O Muse é um serviço remoto: o aplicativo não fornece um modelo de IA local e requer uma conta Muse disponível.

## Recursos

- Mascote flutuante com animações, indicação de estado e acesso ao chat.
- Conversas, tarefas, resultados recentes e configurações em uma área de trabalho.
- Anexos, captura de tela, reprodução de áudio e entrada de voz experimental.
- Login por navegador dedicado e sessão local criptografada; conexão nativa após o pareamento.
- Gerenciamento local de conta, notificações e suporte a proxy do sistema.

A disponibilidade depende da conta, do serviço e dos recursos suportados pela versão. Recursos experimentais exigem validação no ambiente de uso. A integração do navegador remoto dentro do avatar Qin **ainda está pendente**.

## Requisitos

- Node.js 22.12 ou superior e npm.
- Windows x64 ou macOS para execução a partir do código; a configuração de instalador presente é para Windows x64.
- Conta Muse e conexão com a internet. Para o login inicial no Windows, Chrome ou Microsoft Edge instalado.

## Instalação e execução

No terminal, a partir da raiz do repositório:

```powershell
cd desktop-pet
npm ci
npm start
```

No Windows também é possível executar `desktop-pet/instalar.bat` e depois `desktop-pet/iniciar.bat`. Use o menu de conta do mascote para abrir o navegador de login dedicado e autentique-se pessoalmente. Clique no avatar para abrir o chat; arraste a barra superior para movê-lo. O atalho é `Ctrl+Shift+M` no Windows e `Command+Shift+M` no macOS.

## Desenvolvimento e testes

```powershell
cd desktop-pet
npm test
npm run smoke
npm run smoke:avatar
npm run smoke:workspace
npm run smoke:browser
```

Os testes smoke abrem janelas e podem exigir ambiente gráfico; o teste do navegador utiliza uma janela de teste. Para gerar e verificar o instalador Windows:

```powershell
npm run dist:win
npm run verify:win
```

Os artefatos são gerados em `desktop-pet/dist/`. A configuração atual não assina o executável. Os scripts de desenvolvimento e suas opções estão em [package.json](desktop-pet/package.json).

## Estrutura

- `desktop-pet/`: aplicativo Electron, interface e lógica.
- `desktop-pet/assets/qin/`: imagem estática e quatro vídeos de animação do avatar.
- `desktop-pet/native/`: conexão, autenticação e armazenamento de sessão.
- `desktop-pet/test/` e `desktop-pet/scripts/`: testes e ferramentas de desenvolvimento.
- `docs/`: documentação e notas de versão do projeto original.

## Privacidade e segurança

Não inclua credenciais, cookies, perfis de navegador, arquivos de sessão, diagnósticos privados ou arquivos `.env` no repositório. O aplicativo usa um perfil de navegador dedicado para login e protege a sessão local com recursos do sistema. Sair pelo aplicativo limpa a sessão local, mas não necessariamente revoga sessões remotas. Consulte [SEGURANCA-PTBR.md](desktop-pet/SEGURANCA-PTBR.md) e a documentação original para detalhes e limitações.

## Pendências

- Integrar o navegador remoto dentro do avatar Qin.
- Validar recursos experimentais e os testes existentes no ambiente de destino.

## Créditos e licença

Projeto original [Muse Desktop Pet](https://github.com/bayuewind/Muse-desktop-pet), desenvolvido por **bayuewind** e colaboradores. A licença original MIT e o aviso de copyright estão em [LICENSE](LICENSE). Os créditos e as condições dos recursos visuais originais estão em [desktop-pet/assets/README.md](desktop-pet/assets/README.md); a licença do código não concede automaticamente direitos sobre imagens de terceiros. A documentação original foi preservada em [chinês](README.zh-CN.md) e [inglês](README.en.md), além da [documentação técnica](desktop-pet/README.md).
