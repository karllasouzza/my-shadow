/** Fictitious memories and questions, to measure the search in Portuguese. */
export const MEMORIES = `Minha prova de inglês é em março
Tenho medo de falar em público
Quero ler doze livros este ano
Minha irmã se chama Beatriz e mora em Recife
Sou alérgica a camarão
Parei de fumar em 2019
Meu gato Tobias tem quinze anos
Trabalho como enfermeira no turno da noite
Quero aprender a tocar violão
Meu pai morreu quando eu tinha doze anos
Fico ansiosa quando meu chefe marca reunião sem pauta
Corro no parque aos sábados de manhã
Estou juntando dinheiro para conhecer o Japão
Durmo mal quando uso o celular na cama
Minha melhor amiga é a Camila
Não gosto de festas com muita gente
Comecei terapia em agosto
Meu aniversário é no dia 14 de junho
Tomo remédio para pressão todo dia às oito
Quero mudar de carreira e virar programadora
Meu marido viaja a trabalho toda semana
Adoro café sem açúcar
Tenho duas filhas, a Lara e a Sofia
A Lara está com dificuldade em matemática
Escrevo um diário desde os quinze anos
Prometi ligar para minha mãe aos domingos
Tive uma crise de pânico no metrô
Quero parar de comprar por impulso
Meu cartão de crédito estourou em novembro
Faço aula de cerâmica às quintas
Morro de saudade do meu avô
Sinto culpa quando descanso
Meu sonho é abrir uma padaria
Estou lendo Grande Sertão Veredas
Desisti da faculdade de direito no terceiro ano
Meu vizinho faz barulho até tarde
Quero passar menos tempo no Instagram
Me sinto melhor quando medito de manhã
Tenho enxaqueca quando pulo o almoço
Vou me casar em outubro
Meu apartamento é alugado e o contrato vence em maio
Briguei com meu irmão por causa da herança
Sou vegetariana há seis anos
Gosto de filmes de terror antigos
Preciso renovar meu passaporte
Tenho vergonha do meu sotaque
Meu carro vive quebrando
Quero ter paciência com meus filhos
Ganhei uma bolsa de estudos em Portugal
Estudo espanhol pelo aplicativo antes de dormir
Minha avó me ensinou a fazer pão de queijo
Odeio acordar cedo
Meu terapeuta se chama Renato
Escuto música clássica para me concentrar
Quero emagrecer oito quilos
Tenho dor nas costas de tanto ficar sentada
Fui promovida a coordenadora em abril
Minha chefe se chama Patrícia
Evito conversas difíceis com meu namorado
Comprei uma bicicleta para ir ao trabalho
Meu cachorro Bento morreu no ano passado
Sou introvertida e preciso de tempo sozinha
Quero aprender a dizer não
Tenho uma cirurgia no joelho marcada para fevereiro
Minha cor preferida é verde
Participo de um clube do livro com colegas
Devo três mil reais para minha tia
Faço voluntariado em um abrigo de animais
Meu filho Pedro entrou na adolescência e quase não conversa
Procrastino quando a tarefa parece grande
Quero plantar uma horta na varanda
Perdi meu emprego em janeiro
Tenho medo de avião
Meu time é o Bahia
Cozinho para relaxar
Bebo vinho demais nos fins de semana
Minha senha de vida é um passo de cada vez
Quero escrever um romance policial
Meu orientador de mestrado é o professor Álvaro
Entrego a dissertação em dezembro
Sofri bullying na escola
Uso óculos desde criança
Minha sogra vem morar com a gente
Aprendi a nadar aos trinta anos
Tenho insônia antes de viagens
Sinto inveja da minha prima
Quero fazer as pazes com o Marcos
Meu computador é antigo e trava
Rezo antes de dormir
Fiz uma tatuagem de borboleta no ombro
Tenho diabetes tipo dois
Assisto novela com minha avó
Quero correr uma meia maratona
Meu casamento está em crise
Guardo tudo para a última hora
Tenho consulta com a dentista na terça
Minha banda favorita é Os Mutantes
Moro sozinha desde os vinte anos
Quero voltar a desenhar
Choro quando fico com raiva`.split("\n");

/** [question, part of the expected memory] */
type Case = [string, string];

/** Used to adjust the search. */
export const DEV_CASES: Case[] = [
  ["quando é minha prova de inglês?", "prova de inglês"],
  ["como me acalmo antes de falar para uma plateia?", "falar em público"],
  ["quantos livros eu queria ler?", "doze livros"],
  ["onde mora minha irmã?", "Beatriz"],
  ["posso comer moqueca de camarão?", "camarão"],
  ["qual é a idade do Tobias?", "Tobias"],
  ["me ajuda a treinar violão", "violão"],
  ["meu chefe marcou uma reunião de novo", "reunião sem pauta"],
  ["acho que vou correr no parque", "Corro no parque"],
  ["quanto falta para eu ir ao Japão?", "Japão"],
  ["a Camila não me respondeu", "Camila"],
  ["quero um presente de aniversário", "aniversário"],
  ["já tomei meu remédio?", "remédio"],
  ["vale a pena estudar programação?", "programadora"],
  ["a Lara tirou nota baixa", "matemática"],
  ["tive outra crise de pânico", "pânico"],
  ["comprei três blusas por impulso", "impulso"],
  ["meu cartão de crédito chegou alto", "cartão"],
  ["hoje teve aula de cerâmica", "cerâmica"],
  ["estou me sentindo culpada por descansar", "culpa"],
  ["penso em largar tudo e abrir a padaria", "padaria"],
  ["fiquei duas horas no Instagram", "Instagram"],
  ["minha cabeça está doendo, é enxaqueca", "enxaqueca"],
  ["falta muito para o meu casamento em outubro?", "casar"],
  ["o contrato do apartamento está acabando", "contrato"],
  ["não falo com meu irmão faz meses", "herança"],
  ["sugere um jantar vegetariano", "vegetariana"],
  ["o que levo para viajar? falta o passaporte", "passaporte"],
  ["que música coloco para concentrar?", "música clássica"],
  ["estou com dor nas costas", "costas"],
];

/** Kept apart: only for the final measure. */
export const TEST_CASES: Case[] = [
  ["quem é a minha chefe mesmo?", "Patrícia"],
  ["não consigo dizer não para ninguém", "dizer não"],
  ["quando vai ser a cirurgia?", "cirurgia"],
  ["qual cor eu pinto a sala?", "cor preferida"],
  ["o que o clube vai ler agora?", "clube do livro"],
  ["quanto eu devo para minha tia?", "três mil"],
  ["quero ajudar mais os animais", "abrigo"],
  ["o Pedro não quis jantar com a gente", "Pedro"],
  ["estou procrastinando um relatório enorme", "Procrastino"],
  ["o que dá para plantar na varanda?", "horta"],
  ["vou pegar um avião semana que vem", "medo de avião"],
  ["o Bahia ganhou ontem!", "Bahia"],
  ["quero cozinhar algo hoje", "Cozinho"],
  ["bebi demais de novo", "vinho"],
  ["tenho um começo para o meu romance", "romance policial"],
  ["mandei um e-mail para o professor Álvaro", "Álvaro"],
  ["será que termino a dissertação a tempo?", "dissertação"],
  ["minha sogra reclamou da comida", "sogra"],
  ["amanhã viajo e sei que não vou dormir", "insônia"],
  ["vi as fotos da minha prima e fiquei mal", "prima"],
  ["mandei mensagem para o Marcos", "Marcos"],
  ["meu computador travou outra vez", "computador"],
  ["posso comer esse doce com a minha diabetes?", "diabetes"],
  ["como treino para a meia maratona?", "maratona"],
  ["deixei tudo para a última hora", "última hora"],
  ["que dia é a dentista?", "dentista"],
  ["comprei papel e lápis para desenhar", "desenhar"],
  ["chorei de raiva no trabalho", "Choro"],
  ["não aguento mais o barulho do vizinho", "vizinho"],
  ["como está o preço do aluguel?", "alugado"],
];

/** Nothing above helps with these. */
export const UNRELATED = [
  "qual é a capital da Austrália?",
  "me explica a fotossíntese",
  "quanto é 17 vezes 23?",
  "oi, tudo bem?",
  "me conta uma piada",
  "o que é inflação?",
  "traduz bom dia para o francês",
  "qual planeta é o maior?",
  "como funciona um motor elétrico?",
  "me indica um exercício de respiração",
  "estou com frio",
  "o que significa resiliência?",
  "faz um resumo da Revolução Francesa",
  "está chovendo muito",
  "obrigada pela ajuda",
  "como tiro mancha de caneta?",
  "me dá uma receita de bolo de cenoura",
  "quem pintou a Mona Lisa?",
  "o que são buracos negros?",
  "hoje foi um dia estranho",
];
