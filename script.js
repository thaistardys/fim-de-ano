import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import {
    getFirestore,
    collection,
    addDoc,
    onSnapshot,
    doc,
    updateDoc,
    deleteDoc,
    query,
    orderBy,
    writeBatch,
    getDocs
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyDtKiAeBOb7xEp20QK3sQKnvpVk_BgoXpU",
    authDomain: "fim-de-ano-f3a86.firebaseapp.com",
    projectId: "fim-de-ano-f3a86",
    storageBucket: "fim-de-ano-f3a86.firebasestorage.app",
    messagingSenderId: "409387158865",
    appId: "1:409387158865:web:0a03cd7287e5f4ee575770"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const colecaoLista = collection(db, "lista_ano_novo");

const secaoForm = document.getElementById('secao-form');
const formTitulo = document.getElementById('form-titulo');
const btnCancelarEdicao = document.getElementById('btn-cancelar-edicao');
const btnSubmit = document.getElementById('btn-submit');
const formItem = document.getElementById('form-item');
const inputNome = document.getElementById('nome');
const selectCategoria = document.getElementById('categoria');
const inputQuantidade = document.getElementById('quantidade');
const selectUnidade = document.getElementById('unidade');

const inputFiltroTexto = document.getElementById('filtro-texto');
const selectFiltroCategoria = document.getElementById('filtro-categoria');
const selectFiltroStatus = document.getElementById('filtro-status');
const btnLimparFiltro = document.getElementById('btn-limpar-filtro');
const listaTituloEl = document.getElementById('lista-titulo');

const listaItensEl = document.getElementById('lista-itens');
const totalGeralEl = document.getElementById('total-geral');
const totalCarrinhoEl = document.getElementById('total-carrinho');
const btnLimpar = document.getElementById('btn-limpar');
const statusSyncEl = document.getElementById('status-sync');

let itens = [];
let timersPreco = {};
let timersQtd = {};
let itemEditandoId = null;

const ordemCategorias = [
    "Bebidas",
    "Frios e Petiscos",
    "Ceia e Carnes",
    "Farofa",
    "Hortifruti",
    "Descartáveis e Taças",
    "Outros"
];

const iconesCategoria = {
    "Bebidas": "🥂",
    "Frios e Petiscos": "🧀",
    "Ceia e Carnes": "🍖",
    "Farofa": "🥣",
    "Hortifruti": "🍇",
    "Descartáveis e Taças": "🍽️",
    "Outros": "🛍️"
};

const palavrasGramas = ['queijo', 'azeitona', 'presunto', 'salame', 'peito de peru', 'castanha', 'nozes', 'uva passa', 'frios', 'bacon', 'calabresa'];
const palavrasKg = ['carne', 'picanha', 'pernil', 'tender', 'bacalhau', 'frango', 'chester', 'peru', 'costela', 'alcatra', 'linguiça', 'linguica', 'uva', 'batata', 'cebola', 'tomate', 'banana', 'maçã', 'maca', 'pêssego', 'pessego', 'ameixa', 'manga', 'melancia', 'abacaxi', 'limão', 'limao'];

function normalizarTexto(texto) {
    return texto
        .toLowerCase()
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "");
}

inputNome.addEventListener('input', () => {
    if (itemEditandoId) return;
    const texto = inputNome.value.toLowerCase();
    if (palavrasKg.some(palavra => texto.includes(palavra))) {
        selectUnidade.value = 'kg';
    } else if (palavrasGramas.some(palavra => texto.includes(palavra))) {
        selectUnidade.value = 'g';
    }
});

function temFiltroAtivo() {
    return (
        inputFiltroTexto.value.trim() !== '' ||
        selectFiltroCategoria.value !== 'Todas' ||
        selectFiltroStatus.value !== 'todos'
    );
}

function atualizarBotaoLimparFiltro() {
    btnLimparFiltro.style.display = temFiltroAtivo() ? 'inline-block' : 'none';
}

inputFiltroTexto.addEventListener('input', () => {
    atualizarBotaoLimparFiltro();
    renderizarLista();
});

selectFiltroCategoria.addEventListener('change', () => {
    atualizarBotaoLimparFiltro();
    renderizarLista();
});

selectFiltroStatus.addEventListener('change', () => {
    atualizarBotaoLimparFiltro();
    renderizarLista();
});

btnLimparFiltro.addEventListener('click', () => {
    inputFiltroTexto.value = '';
    selectFiltroCategoria.value = 'Todas';
    selectFiltroStatus.value = 'todos';
    atualizarBotaoLimparFiltro();
    renderizarLista();
});

function temQuantidadeValida(qtd) {
    return typeof qtd === 'number' && !Number.isNaN(qtd) && qtd > 0;
}

function entrarModoEdicao(item) {
    itemEditandoId = item.id;
    inputNome.value = item.nome;
    selectCategoria.value = item.categoria;
    inputQuantidade.value = temQuantidadeValida(item.quantidade) ? item.quantidade : '';
    selectUnidade.value = item.unidade;

    formTitulo.textContent = "Editando Item";
    btnSubmit.textContent = "Salvar Alterações";
    btnSubmit.classList.add('modo-salvar');
    btnCancelarEdicao.style.display = 'inline-block';
    secaoForm.classList.add('editando');

    renderizarLista();
    secaoForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
    inputNome.focus();
}

function sairModoEdicao() {
    itemEditandoId = null;
    formItem.reset();
    selectUnidade.value = 'un';

    formTitulo.textContent = "Adicionar Item";
    btnSubmit.textContent = "+ Adicionar na Lista";
    btnSubmit.classList.remove('modo-salvar');
    btnCancelarEdicao.style.display = 'none';
    secaoForm.classList.remove('editando');

    renderizarLista();
}

btnCancelarEdicao.addEventListener('click', () => {
    sairModoEdicao();
});

function formatarMoeda(valor) {
    return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function calcularSubtotal(item) {
    const preco = parseFloat(item.preco) || 0;
    const qtd = temQuantidadeValida(item.quantidade) ? item.quantidade : 1;
    if (item.unidade === 'g' || item.unidade === 'kg') {
        return preco;
    }
    return qtd * preco;
}

function atualizarTotais() {
    let totalGeral = 0;
    let totalCarrinho = 0;
    const totaisPorCategoria = {};

    itens.forEach(item => {
        const sub = calcularSubtotal(item);
        totalGeral += sub;
        if (item.comprado) {
            totalCarrinho += sub;
        }
        totaisPorCategoria[item.categoria] = (totaisPorCategoria[item.categoria] || 0) + sub;
    });

    totalGeralEl.textContent = formatarMoeda(totalGeral);
    totalCarrinhoEl.textContent = formatarMoeda(totalCarrinho);

    Object.keys(totaisPorCategoria).forEach(cat => {
        const catTotalEl = document.querySelector(`[data-cat-total="${cat}"]`);
        if (catTotalEl) {
            catTotalEl.textContent = formatarMoeda(totaisPorCategoria[cat]);
        }
    });
}

function obterItensFiltrados() {
    const termo = normalizarTexto(inputFiltroTexto.value.trim());
    const catSelecionada = selectFiltroCategoria.value;
    const statusSelecionado = selectFiltroStatus.value;

    return itens.filter(item => {
        const bateCategoria = catSelecionada === 'Todas' || item.categoria === catSelecionada;
        const bateNome = termo === '' || normalizarTexto(item.nome).includes(termo);
        const bateStatus =
            statusSelecionado === 'todos' ||
            (statusSelecionado === 'pendentes' && !item.comprado) ||
            (statusSelecionado === 'comprados' && item.comprado);
        return bateCategoria && bateNome && bateStatus;
    });
}

function renderizarLista() {
    const elementoFocado = document.activeElement;
    const idFocado = elementoFocado ? elementoFocado.getAttribute('data-id') : null;
    let classeFocada = null;
    if (elementoFocado) {
        if (elementoFocado.classList.contains('input-preco')) classeFocada = 'input-preco';
        if (elementoFocado.classList.contains('input-qtd-rapida')) classeFocada = 'input-qtd-rapida';
    }

    listaItensEl.innerHTML = '';

    if (itens.length === 0) {
        listaTituloEl.textContent = 'Minha Lista';
        listaItensEl.innerHTML = '<div class="vazio-msg">Sua lista está vazia. Adicione itens acima! 🍾</div>';
        atualizarTotais();
        return;
    }

    const itensFiltrados = obterItensFiltrados();

    listaTituloEl.textContent = temFiltroAtivo()
        ? `Minha Lista (${itensFiltrados.length} de ${itens.length})`
        : `Minha Lista (${itens.length})`;

    if (itensFiltrados.length === 0) {
        listaItensEl.innerHTML = '<div class="vazio-msg">Nenhum item encontrado com esse filtro. 🔎</div>';
        atualizarTotais();
        return;
    }

    const categoriasPresentes = [...new Set(itensFiltrados.map(i => i.categoria))];
    categoriasPresentes.sort((a, b) => {
        const idxA = ordemCategorias.indexOf(a);
        const idxB = ordemCategorias.indexOf(b);
        return (idxA === -1 ? 99 : idxA) - (idxB === -1 ? 99 : idxB);
    });

    categoriasPresentes.forEach(categoria => {
        const itensCategoria = itensFiltrados.filter(i => i.categoria === categoria);
        const totalCategoria = itensCategoria.reduce((acc, item) => acc + calcularSubtotal(item), 0);
        const icone = iconesCategoria[categoria] || '📦';

        const grupoEl = document.createElement('div');
        grupoEl.className = 'categoria-grupo';

        const headerGrupo = document.createElement('div');
        headerGrupo.className = 'categoria-titulo';
        headerGrupo.innerHTML = `
            <h3>${icone} ${categoria} (${itensCategoria.length})</h3>
            <span class="categoria-subtotal" data-cat-total="${categoria}">${formatarMoeda(totalCategoria)}</span>
        `;
        grupoEl.appendChild(headerGrupo);

        itensCategoria.forEach((item) => {
            const subtotal = calcularSubtotal(item);
            const qtdDefinida = temQuantidadeValida(item.quantidade);

            const labelPreco = (item.unidade === 'g' || item.unidade === 'kg')
                ? 'Total R$:'
                : 'Un. R$:';

            const emEdicao = item.id === itemEditandoId;

            const card = document.createElement('div');
            card.className = `item-card ${item.comprado ? 'comprado' : ''} ${emEdicao ? 'em-edicao' : ''}`;

            card.innerHTML = `
                <div class="item-topo">
                    <div class="item-check-info">
                        <input type="checkbox" class="item-check" data-id="${item.id}" ${item.comprado ? 'checked' : ''}>
                        <div class="item-detalhes">
                            <span class="item-nome">${item.nome}</span>
                        </div>
                    </div>
                    <div class="item-acoes">
                        <button type="button" class="btn-acao btn-editar" data-id="${item.id}" title="Editar item">✏️</button>
                        <button type="button" class="btn-acao btn-remover" data-id="${item.id}" title="Remover item">✕</button>
                    </div>
                </div>

                <div class="item-valores">
                    <div class="inputs-rapidos">
                        <div class="campo-inline">
                            <label>Qtd:</label>
                            <input type="number" class="input-qtd-rapida" data-id="${item.id}" min="0.01" step="any" placeholder="—" value="${qtdDefinida ? item.quantidade : ''}">
                            <span class="unidade-sufixo">${item.unidade}</span>
                        </div>
                        <div class="campo-inline">
                            <label>${labelPreco}</label>
                            <input type="number" class="input-preco" data-id="${item.id}" min="0" step="0.01" placeholder="0,00" value="${item.preco > 0 ? item.preco : ''}">
                        </div>
                    </div>
                    <div class="item-subtotal">
                        <span>Subtotal</span>
                        <strong id="sub-${item.id}">${formatarMoeda(subtotal)}</strong>
                    </div>
                </div>
            `;

            grupoEl.appendChild(card);
        });

        listaItensEl.appendChild(grupoEl);
    });

    if (classeFocada && idFocado) {
        const novoInput = listaItensEl.querySelector(`.${classeFocada}[data-id="${idFocado}"]`);
        if (novoInput) {
            novoInput.focus();
        }
    }

    atualizarTotais();
}

const q = query(colecaoLista, orderBy("criadoEm", "desc"));

onSnapshot(q, (snapshot) => {
    statusSyncEl.textContent = "Nuvem OK";
    statusSyncEl.className = "status-badge online";

    itens = snapshot.docs.map(docSnap => ({
        id: docSnap.id,
        ...docSnap.data()
    }));

    renderizarLista();
}, (error) => {
    console.error("Erro no Firestore:", error);
    statusSyncEl.textContent = "Erro de permissão";
    statusSyncEl.className = "status-badge erro";
    listaItensEl.innerHTML = '<div class="vazio-msg">Não foi possível ler o banco. Verifique se o Firestore está criado em Modo de Teste no console do Firebase.</div>';
});

formItem.addEventListener('submit', async (e) => {
    e.preventDefault();

    const qtdValor = parseFloat(inputQuantidade.value);

    const dadosItem = {
        nome: inputNome.value.trim(),
        categoria: selectCategoria.value,
        quantidade: !Number.isNaN(qtdValor) && qtdValor > 0 ? qtdValor : null,
        unidade: selectUnidade.value
    };

    if (itemEditandoId) {
        const idParaAtualizar = itemEditandoId;
        sairModoEdicao();

        try {
            const itemRef = doc(db, "lista_ano_novo", idParaAtualizar);
            await updateDoc(itemRef, dadosItem);
        } catch (error) {
            console.error("Erro ao editar:", error);
            alert("Erro ao atualizar o item no Firebase.");
        }
        return;
    }

    const novoItem = {
        ...dadosItem,
        preco: 0,
        comprado: false,
        criadoEm: Date.now()
    };

    formItem.reset();
    selectUnidade.value = 'un';
    inputNome.focus();

    try {
        await addDoc(colecaoLista, novoItem);
    } catch (error) {
        console.error("Erro ao adicionar:", error);
        alert("Erro ao salvar no Firebase. Confira se o Firestore Database está ativado.");
    }
});

listaItensEl.addEventListener('change', async (e) => {
    if (e.target.classList.contains('item-check')) {
        const id = e.target.getAttribute('data-id');
        const itemRef = doc(db, "lista_ano_novo", id);
        await updateDoc(itemRef, {
            comprado: e.target.checked
        });
    }
});

listaItensEl.addEventListener('input', (e) => {
    if (e.target.classList.contains('input-qtd-rapida')) {
        const id = e.target.getAttribute('data-id');
        const valorDigitado = parseFloat(e.target.value);
        const novaQtd = !Number.isNaN(valorDigitado) && valorDigitado > 0 ? valorDigitado : null;

        const itemLocal = itens.find(i => i.id === id);
        if (itemLocal) {
            itemLocal.quantidade = novaQtd;
            const subEl = document.getElementById(`sub-${id}`);
            if (subEl) {
                subEl.textContent = formatarMoeda(calcularSubtotal(itemLocal));
            }
            atualizarTotais();
        }

        clearTimeout(timersQtd[id]);
        timersQtd[id] = setTimeout(async () => {
            const itemRef = doc(db, "lista_ano_novo", id);
            await updateDoc(itemRef, { quantidade: novaQtd });
        }, 500);
    }

    if (e.target.classList.contains('input-preco')) {
        const id = e.target.getAttribute('data-id');
        const novoPreco = parseFloat(e.target.value) || 0;

        const itemLocal = itens.find(i => i.id === id);
        if (itemLocal) {
            itemLocal.preco = novoPreco;
            const subEl = document.getElementById(`sub-${id}`);
            if (subEl) {
                subEl.textContent = formatarMoeda(calcularSubtotal(itemLocal));
            }
            atualizarTotais();
        }

        clearTimeout(timersPreco[id]);
        timersPreco[id] = setTimeout(async () => {
            const itemRef = doc(db, "lista_ano_novo", id);
            await updateDoc(itemRef, { preco: novoPreco });
        }, 500);
    }
});

listaItensEl.addEventListener('click', async (e) => {
    const btnEditar = e.target.closest('.btn-editar');
    if (btnEditar) {
        const id = btnEditar.getAttribute('data-id');
        const itemEncontrado = itens.find(i => i.id === id);
        if (itemEncontrado) {
            entrarModoEdicao(itemEncontrado);
        }
        return;
    }

    const btnRemover = e.target.closest('.btn-remover');
    if (btnRemover) {
        const id = btnRemover.getAttribute('data-id');
        if (itemEditandoId === id) {
            sairModoEdicao();
        }
        const itemRef = doc(db, "lista_ano_novo", id);
        await deleteDoc(itemRef);
    }
});

btnLimpar.addEventListener('click', async () => {
    if (itens.length === 0) return;
    if (confirm('Deseja apagar todos os itens da lista na nuvem?')) {
        if (itemEditandoId) {
            sairModoEdicao();
        }
        const snapshot = await getDocs(colecaoLista);
        const batch = writeBatch(db);
        snapshot.docs.forEach((docSnap) => {
            batch.delete(docSnap.ref);
        });
        await batch.commit();
    }
});
