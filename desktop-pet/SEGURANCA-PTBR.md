# Qin Desktop - reforco de seguranca

Base: Qin_Desktop_PTBR.zip. A lista de destinos do transporte nativo permite somente HTTPS muse.ai/api/session, muse.ai/api/hatch/token e WSS hatch.metaaivm.com/v1/noise. Bloqueios aparecem no diagnostico existente, sem URL, token ou cookie. O login em navegador dedicado continua livre para provedores de identidade; esta regra nao e um firewall global.

Novos perfis dedicados recebem preferencias para desativar salvamento de senhas e preenchimento automatico. O Chrome habitual nao e modificado. A captura de tela exige confirmacao adicional. O mascote nega permissoes de navegador; o chat conserva a autorizacao temporaria de microfone. IPC exige a janela e o frame principal esperados. O cofre criptografado e a limpeza local pelo menu de conta foram preservados; sair localmente nao revoga a sessao remota.

Execute auditar_dependencias.bat para consultar vulnerabilidades conhecidas; nao executa npm audit fix. A auditoria depende de rede e nao substitui antivirus. O instalador original e as dependencias fixadas foram mantidos para evitar alteracoes incompatíveis.

Validacao local: 72 testes aprovados, 20 falhas; a base sem alteracoes tinha 70 aprovados e as mesmas 20 falhas (dependencias ausentes e tres testes preexistentes). Dois novos testes aprovados. Windows, login real, trafego completo, dependencias e executavel nao foram validados. Nao ha garantia de ausencia de malware. Use conta de teste e mantenha uma copia da versao anterior.
