const palette = [
  "#ef476f",
  "#06d6a0",
  "#ffd166",
  "#7b61ff",
  "#38bdf8",
  "#ff8c42"
];

const initialBottles = [
  ["#ef476f", "#06d6a0", "#ef476f", "#ffd166"],
  ["#06d6a0", "#ffd166", "#06d6a0", "#ef476f"],
  ["#ffd166", "#ef476f", "#ffd166", "#06d6a0"],
  [],
  []
];

const STORAGE_KEY = "colorSortProgress";

let progress = loadProgress();

let bottles = [];
let selected = null;
let moves = 0;
let level = progress.unlockedLevel;
let finished = false;
let history = [];
let isPouring = false;
let pourTimer = null;

const bottlesArea = document.getElementById("bottles");
const message = document.getElementById("message");
const undoButton = document.getElementById("undo");
const hintButton = document.getElementById("hint");
const movesLabel = document.getElementById("moves");
const bestLabel = document.getElementById("bestLabel");

const settingsModal = document.getElementById("settingsModal");
const victoryModal = document.getElementById("victoryModal");
const levelsModal = document.getElementById("levelsModal");

// PROGRESSO

function loadProgress() {
  try {
    const saved = JSON.parse(
      localStorage.getItem(STORAGE_KEY)
    );

    if (
      saved &&
      Number.isInteger(saved.unlockedLevel) &&
      saved.unlockedLevel >= 1 &&
      saved.records &&
      typeof saved.records === "object"
    ) {
      return saved;
    }
  } catch (error) {}

  return {
    unlockedLevel: 1,
    records: {}
  };
}

function saveProgress() {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify(progress)
  );
}

function getBestScore(levelNumber) {
  return progress.records[levelNumber] ?? null;
}

function updateBestLabel() {
  const best = getBestScore(level);

  bestLabel.textContent =
    best === null ? "—" : best + " movimentos";
}

function registerLevelCompletion() {
  const oldRecord = getBestScore(level);

  const isNewRecord =
    oldRecord === null || moves < oldRecord;

  if (isNewRecord) {
    progress.records[level] = moves;
  }

  if (level >= progress.unlockedLevel) {
    progress.unlockedLevel = level + 1;
  }

  saveProgress();

  return isNewRecord;
}

// SOM

let audioContext;

function playSound(frequency = 440, duration = 0.09) {
  try {
    audioContext ??= new (
      window.AudioContext || window.webkitAudioContext
    )();

    if (audioContext.state === "suspended") {
      audioContext.resume();
    }

    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();

    oscillator.type = "sine";
    oscillator.frequency.value = frequency;

    gain.gain.setValueAtTime(0.08, audioContext.currentTime);

    gain.gain.exponentialRampToValueAtTime(
      0.001,
      audioContext.currentTime + duration
    );

    oscillator.connect(gain);
    gain.connect(audioContext.destination);

    oscillator.start();
    oscillator.stop(audioContext.currentTime + duration);
  } catch (error) {}
}

// GERAÇÃO DE NÍVEIS

function createLevel(currentLevel) {
  const colorCount = Math.min(
    3 + Math.floor((currentLevel - 1) / 2),
    palette.length
  );

  const colors = [];

  for (let i = 0; i < colorCount; i++) {
    colors.push(
      palette[(i + currentLevel - 1) % palette.length]
    );
  }

  const result = [];

  /*
    Cada garrafa recebe:
    - 2 unidades de uma cor;
    - 2 unidades da próxima cor.

    Essa organização em ciclo foi planejada
    para permitir a separação das cores usando
    as duas garrafas vazias.
  */

  for (let i = 0; i < colorCount; i++) {
    const currentColor = colors[i];
    const nextColor = colors[(i + 1) % colorCount];

    result.push([
      currentColor,
      currentColor,
      nextColor,
      nextColor
    ]);
  }

  result.push([]);
  result.push([]);

  return result;
}

// INICIAR JOGO

function startGame() {
  clearTimeout(pourTimer);

  isPouring = false;
  bottles = createLevel(level);

  selected = null;
  moves = 0;
  finished = false;
  history = [];

  movesLabel.textContent = moves;

  document.getElementById("levelLabel").textContent =
    "Nível " + level;

  updateBestLabel();

  message.textContent = "Escolha uma garrafa para começar.";

  victoryModal.classList.remove("open");
  levelsModal.classList.remove("open");

  updateButtons();
  render();
}

// DESENHAR GARRAFAS

function render() {
  bottlesArea.innerHTML = "";

  bottles.forEach((bottle, index) => {
    const element = document.createElement("div");

    element.className = "bottle";

    if (selected === index) {
      element.classList.add("selected");
    }

    bottle.forEach(color => {
      const liquid = document.createElement("div");

      liquid.className = "liquid";
      liquid.style.background = color;

      element.appendChild(liquid);
    });

    element.onclick = () => chooseBottle(index);

    bottlesArea.appendChild(element);
  });
}

// ESCOLHER GARRAFAS

function chooseBottle(index) {
  if (finished || isPouring) return;

  playSound(390, 0.05);

  if (selected === null) {
    if (bottles[index].length === 0) return;

    selected = index;

    message.textContent =
      "Agora escolha a garrafa de destino.";

    render();
    return;
  }

  if (selected === index) {
    selected = null;

    message.textContent = "Seleção cancelada.";

    render();
    return;
  }

  moveLiquid(selected, index);
}

// TRANSFERÊNCIA ANIMADA

function moveLiquid(from, to) {
  const source = bottles[from];
  const target = bottles[to];

  if (source.length === 0 || target.length >= 4) {
    selected = null;
    message.textContent = "Movimento inválido!";
    render();
    return;
  }

  const color = source[source.length - 1];

  if (
    target.length > 0 &&
    target[target.length - 1] !== color
  ) {
    selected = null;
    message.textContent =
      "Só pode juntar cores iguais!";

    render();
    return;
  }

  history.push({
    bottles: bottles.map(b => [...b]),
    moves: moves
  });

  const elements =
    bottlesArea.querySelectorAll(".bottle");

  const sourceElement = elements[from];
  const targetElement = elements[to];

  const areaRect =
    bottlesArea.getBoundingClientRect();

  const sourceRect =
    sourceElement.getBoundingClientRect();

  const targetRect =
    targetElement.getBoundingClientRect();

  const sourceX =
    sourceRect.left + sourceRect.width / 2 - areaRect.left;

  const sourceY =
    sourceRect.top - areaRect.top;

  const targetX =
    targetRect.left + targetRect.width / 2 - areaRect.left;

  const targetY =
    targetRect.top - areaRect.top;

  const dx = targetX - sourceX;
  const dy = targetY - sourceY;

  const travelX = dx * 0.72;
  const travelY = dy * 0.72 - 22;

  const tilt = dx >= 0 ? 58 : -58;

  selected = null;
  isPouring = true;

  updateButtons();

  sourceElement.classList.add("pouring");

  sourceElement.style.setProperty(
    "--pour-x",
    travelX + "px"
  );

  sourceElement.style.setProperty(
    "--pour-y",
    travelY + "px"
  );

  sourceElement.style.setProperty(
    "--pour-angle",
    tilt + "deg"
  );

  message.textContent = "Aproximando a garrafa...";

  playSound(480, 0.12);

  const mouthX = sourceX + travelX;
  const mouthY = sourceY + travelY;

  const endX = targetX;
  const endY = targetY + 5;

  const streamDX = endX - mouthX;
  const streamDY = endY - mouthY;

  const distance = Math.sqrt(
    streamDX * streamDX +
    streamDY * streamDY
  );

  const streamAngle =
    Math.atan2(streamDX, streamDY) * (180 / Math.PI);

  pourTimer = setTimeout(() => {
    const stream = document.createElement("div");

    stream.className = "pour-stream";

    stream.style.left = (mouthX - 4) + "px";
    stream.style.top = mouthY + "px";
    stream.style.height = distance + "px";

    stream.style.background = color;
    stream.style.color = color;

    stream.style.setProperty(
      "--stream-angle",
      streamAngle + "deg"
    );

    bottlesArea.appendChild(stream);

    message.textContent = "Derramando líquido...";

    playSound(580, 0.15);

    let amount = 0;

    for (
      let i = source.length - 1;
      i >= 0 &&
      source[i] === color &&
      target.length + amount < 4;
      i--
    ) {
      amount++;
    }

    pourTimer = setTimeout(() => {
      for (let i = 0; i < amount; i++) {
        target.push(source.pop());
      }

      moves++;

      movesLabel.textContent = moves;

      stream.remove();

      sourceElement.classList.remove("pouring");

      message.textContent =
        "A garrafa está voltando...";

      playSound(650, 0.12);

      pourTimer = setTimeout(() => {
        isPouring = false;

        render();

        if (checkWin()) {
          finishLevel();
        } else {
          message.textContent =
            "Muito bem! Continue organizando.";
        }

        updateButtons();

      }, 520);

    }, 500);

  }, 500);
}

// VITÓRIA

function checkWin() {
  return bottles.every(bottle =>
    bottle.length === 0 ||
    (
      bottle.length === 4 &&
      bottle.every(color => color === bottle[0])
    )
  );
}

// DESFAZER

function undoMove() {
  if (
    history.length === 0 ||
    finished ||
    isPouring
  ) return;

  const previous = history.pop();

  bottles = previous.bottles.map(b => [...b]);
  moves = previous.moves;

  selected = null;

  movesLabel.textContent = moves;

  message.textContent = "Movimento desfeito.";

  playSound(300, 0.1);

  updateButtons();
  render();
}

// DICA

function showHint() {
  if (finished || isPouring) return;

  for (let from = 0; from < bottles.length; from++) {
    const source = bottles[from];

    if (source.length === 0) continue;

    const color = source[source.length - 1];

    for (let to = 0; to < bottles.length; to++) {
      if (from === to) continue;

      const target = bottles[to];

      if (target.length >= 4) continue;

      const sameColor =
        target.length > 0 &&
        target[target.length - 1] === color;

      const empty = target.length === 0;

      if (sameColor || empty) {
        selected = from;

        message.textContent =
          "Dica: leve essa cor para outra garrafa!";

        render();

        playSound(650, 0.15);

        return;
      }
    }
  }

  message.textContent =
    "Nenhum movimento disponível!";
}

// FINALIZAR NÍVEL

function finishLevel() {
  finished = true;
  selected = null;

  const newRecord = registerLevelCompletion();

  updateBestLabel();

  playSound(660, 0.15);

  setTimeout(() => playSound(880, 0.2), 160);

  document.getElementById("victoryText").textContent =
    "Nível " + level +
    " concluído em " + moves + " movimentos!";

  document.getElementById("recordText").textContent =
    newRecord
      ? "🏆 Novo recorde!"
      : "Seu recorde: " + getBestScore(level) + " movimentos";

  const continueButton =
    document.getElementById("continueBtn");

  continueButton.textContent = "Próximo nível →";

  victoryModal.classList.add("open");

  message.textContent =
    "🎉 Todas as cores organizadas!";

  updateButtons();
}

// SELEÇÃO DE NÍVEIS

function renderLevels() {
  const grid = document.getElementById("levelsGrid");

  grid.innerHTML = "";

  const totalLevels = Math.max(
    20,
    progress.unlockedLevel
  );

  for (let i = 1; i <= totalLevels; i++) {
    const button = document.createElement("button");

    button.className = "level-button";

    const unlocked = i <= progress.unlockedLevel;

    if (!unlocked) {
      button.classList.add("locked");
      button.innerHTML = "🔒<small>" + i + "</small>";
      button.disabled = true;
    } else {
      button.textContent = i;

      if (i === level) {
        button.classList.add("current");
      }

      const record = getBestScore(i);

      if (record !== null) {
        button.title = "Recorde: " + record + " movimentos";
      }

      button.onclick = () => {
        level = i;
        startGame();
        playSound(500, 0.08);
      };
    }

    grid.appendChild(button);
  }
}

// BOTÕES

function updateButtons() {
  undoButton.disabled =
    history.length === 0 ||
    finished ||
    isPouring;

  hintButton.disabled =
    finished ||
    isPouring;
}

undoButton.onclick = undoMove;
hintButton.onclick = showHint;

document.getElementById("restart").onclick = () => {
  startGame();
  playSound(440, 0.1);
};

document.getElementById("continueBtn").onclick = () => {
  level++;
  startGame();
  playSound(700, 0.15);
};

document.getElementById("levelsBtn").onclick = () => {
  renderLevels();
  levelsModal.classList.add("open");
  playSound(450, 0.08);
};

document.getElementById("closeLevels").onclick = () => {
  levelsModal.classList.remove("open");
};

levelsModal.onclick = event => {
  if (event.target === levelsModal) {
    levelsModal.classList.remove("open");
  }
};

// CONFIGURAÇÕES

const themeButtons =
  document.querySelectorAll(".theme");

const validThemes = [
  "navy",
  "purple",
  "green",
  "black",
  "ocean"
];

function changeTheme(theme) {
  document.body.dataset.theme = theme;

  themeButtons.forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.theme === theme
    );
  });

  localStorage.setItem("colorSortTheme", theme);
}

document.getElementById("settings").onclick = () => {
  settingsModal.classList.add("open");
};

document.getElementById("closeSettings").onclick = () => {
  settingsModal.classList.remove("open");
};

settingsModal.onclick = event => {
  if (event.target === settingsModal) {
    settingsModal.classList.remove("open");
  }
};

themeButtons.forEach(button => {
  button.onclick = () => {
    changeTheme(button.dataset.theme);
    playSound(500, 0.08);
  };
});

const savedTheme =
  localStorage.getItem("colorSortTheme");

changeTheme(
  validThemes.includes(savedTheme)
    ? savedTheme
    : "navy"
);

// INICIAR

startGame();