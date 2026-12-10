import { CommonModule } from '@angular/common';
import { AfterViewInit, Component, ElementRef, inject, OnDestroy, OnInit, QueryList, ViewChildren } from '@angular/core';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputMaskModule } from 'primeng/inputmask';
import { InputTextModule } from 'primeng/inputtext';
import { PanelModule } from 'primeng/panel';
import { TituloService } from '../../service/titulo.service';
import { ActivatedRoute, Router } from '@angular/router';
import { SelectModule } from 'primeng/select';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TabsModule } from 'primeng/tabs';
import { TooltipModule } from 'primeng/tooltip';
import { MessageService } from 'primeng/api';
import { QRCodeComponent } from 'angularx-qrcode';
import { Subscription } from 'rxjs';
import { PagamentoSseService } from '../../service/pagamento-sse.service';
import { environment } from '../../../environments/environment';
import { isValidCpf } from '../validation/cpf.validator';
import { VendedorService } from '../../service/vendedor.service';

@Component({
  selector: 'app-pay-ticket',
  imports: [
    CommonModule, 
    FormsModule, 
    PanelModule, 
    DialogModule, 
    SelectModule,
    InputTextModule, 
    InputMaskModule, 
    ButtonModule,
    ReactiveFormsModule,
    ProgressSpinnerModule,
    TabsModule,
    TooltipModule,
    QRCodeComponent
  ],
  templateUrl: './pay-ticket.component.html',
  styleUrl: './pay-ticket.component.css'
})
export class PayTicketComponent implements OnInit, AfterViewInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private readonly vendedorService = inject(VendedorService);

  premiacaoUrl = environment.urlResultado;

  environment = environment;

  @ViewChildren('botaoComprar') botoesComprar?: QueryList<ElementRef<HTMLElement>>;

  tabAtiva = '0';
  botaoVisivel = false;
  private observer?: IntersectionObserver;
  private elementoObservado?: HTMLElement;
  private botoesComprarChangesSub?: Subscription;

  visible = true;
  estados: any[] = [];
  municipios: any[] = [];
  modalProduto = false;
  produtosModal: any[] = [];
  produtoSelecionado: any = {};

  loading = false;
  precisaCadastrar = false;

  myForm!: FormGroup;

  documento = '';
  cpfErro = '';

  podeComprar = false;

  nomeComprador = '';

  tituloComprar: any = [];

  cpfComprador = '';

  liberadoComprar = false;

  dataSorteio = '';

  sorteioId = 0;

  premios: any = [];

  produtos: any[] = [];

  semSorteio: any = {};

  recarregamentosUsados = 0;
  readonly maxRecarregamentos = 5;

  visiblePix = false;
  dadosPagamento: any = {};
  tempoExpiracaoPix = '';

  pagamentoConfirmado = false;

  private countdownInterval?: ReturnType<typeof setInterval>;
  private readonly tempoExpiracaoSegundos = 10 * 60;

  private sseSubscription!: Subscription;

  constructor(
    private tituloService: TituloService, 
    private router : Router, 
    private message: MessageService,
    private pagamentoSseService: PagamentoSseService) {
  }

  ngOnInit(): void {
    this.route.params.subscribe(params => {
      if (params['vendedor']) {
        this.vendedorService.setVendedor(params['vendedor']);
      }
    });
  }

  ngAfterViewInit(): void {
    this.botoesComprarChangesSub = this.botoesComprar?.changes.subscribe(() => {
      this.reconectarObserverBotao();
    });

    this.reconectarObserverBotao();
  }

  onTabChange(tab: string | number): void {
    this.tabAtiva = String(tab);
    this.elementoObservado = undefined;
    this.botaoVisivel = false;

    queueMicrotask(() => this.reconectarObserverBotao());
  }

  private reconectarObserverBotao(): void {
    const indice = Number(this.tabAtiva);
    const elemento = this.botoesComprar?.get(indice)?.nativeElement;

    if (!elemento) {
      return;
    }

    if (elemento === this.elementoObservado) {
      this.atualizarVisibilidadeBotao(elemento);
      return;
    }

    this.elementoObservado = elemento;
    this.observer?.disconnect();
    this.observer = new IntersectionObserver(
      ([entry]) => {
        this.botaoVisivel = entry.isIntersecting;
      },
      { threshold: 0.1 }
    );
    this.observer.observe(elemento);
    this.atualizarVisibilidadeBotao(elemento);
  }

  private atualizarVisibilidadeBotao(elemento: HTMLElement): void {
    const rect = elemento.getBoundingClientRect();
    const alturaVisivel = window.innerHeight || document.documentElement.clientHeight;

    this.botaoVisivel = rect.height > 0
      && rect.top < alturaVisivel
      && rect.bottom > 0;
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    this.botoesComprarChangesSub?.unsubscribe();
    this.pararContadorPix();
    if (this.sseSubscription) {
      this.sseSubscription.unsubscribe();
    }
  }

  get quantidadeTitulosSelecionados(): number {
    return this.tituloComprar.filter((titulo: any) => titulo.selecionado).length;
  }

  get valorTotalSelecionado(): number {
    return this.tituloComprar
      .filter((titulo: any) => titulo.selecionado)
      .reduce((total: number, titulo: any) => total + (Number(titulo.preco) || 0), 0);
  }

  quantidadeSelecionadosPorProduto(produto: string): number {
    return this.tituloComprar.filter(
      (titulo: any) => titulo.descricao === produto && titulo.selecionado
    ).length;
  }

  desmarcarTodos(): void {
    this.tituloComprar.forEach((titulo: any) => {
      titulo.selecionado = false;
    });
  }

  get recarregamentosRestantes(): number {
    return this.maxRecarregamentos - this.recarregamentosUsados;
  }

  get podeRecarregar(): boolean {
    return this.recarregamentosRestantes > 0;
  }

  formatarValor(valor: number): string {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
      minimumFractionDigits: 2
    }).format(valor);
  }

  private normalizarTitulos(titulos: any[]): any[] {
    return titulos.map((titulo: any) => ({ ...titulo, selecionado: false }));
  }

  private iniciarContadorPix(): void {
    this.pararContadorPix();
    let segundosRestantes = this.tempoExpiracaoSegundos;
    this.atualizarTempoExpiracao(segundosRestantes);

    this.countdownInterval = setInterval(() => {
      segundosRestantes--;

      if (segundosRestantes <= 0) {
        this.atualizarTempoExpiracao(0);
        this.pararContadorPix();
        return;
      }

      this.atualizarTempoExpiracao(segundosRestantes);
    }, 1000);
  }

  private atualizarTempoExpiracao(segundos: number): void {
    if (segundos <= 0) {
      this.tempoExpiracaoPix = 'Tempo para pagamento expirado';
      return;
    }

    const minutos = Math.floor(segundos / 60);
    const segs = segundos % 60;
    this.tempoExpiracaoPix = `${minutos.toString().padStart(2, '0')}:${segs.toString().padStart(2, '0')}`;
  }

  private pararContadorPix(): void {
    if (this.countdownInterval) {
      clearInterval(this.countdownInterval);
      this.countdownInterval = undefined;
    }
  }

  entrar() {
    const cpfLimpo = this.documento.replace(/\D/g, '');

    if (cpfLimpo.length < 11) {
      this.cpfErro = 'CPF incompleto.';
      return;
    }

    if (!isValidCpf(cpfLimpo)) {
      this.cpfErro = 'CPF inválido.';
      return;
    }

    this.cpfErro = '';
    this.cpfComprador = cpfLimpo;

    this.tituloService.isExistClient(cpfLimpo).subscribe({
      next: (data) => {
        this.visible = false;
        this.nomeComprador = data.nome;

        if(data.qtdAberto > 1) {
          this.produtosModal = data.sorteios;
          this.modalProduto = true;
        }else {
          this.podeComprar = true;
          this.produtosModal = data.sorteios;
          this.produtoSelecionado = data.sorteios[0];
          this.carregarTitulos(data.sorteios[0].id);
        }
      },
      error: (error) => {
        this.tituloService.getEstados().subscribe({
          next: (data) => {
            this.estados = data.map(e => { return {name: e.nome, code: e.sigla}; })
          }
        });
        this.initForm()
        this.precisaCadastrar = true;
      }
    });
  }

  recarregar() {
    if (this.recarregamentosRestantes <= 0) {
      this.message.add({
        severity: 'warn',
        summary: 'Atenção',
        detail: 'Você já utilizou todas as recargas disponíveis.'
      });
      return;
    }

    this.carregarTitulos(this.produtoSelecionado.id);
  }

  getImagemSorteio(produto: string): string {
    return this.tituloComprar.find((titulo: any) => titulo.descricao === produto)?.linkPropaganda;
  }

  selecionarProduto(produto: any) {
    this.produtoSelecionado = produto;
    this.modalProduto = false;
    
    this.carregarTitulos(produto.id);
    this.podeComprar = true;
  }

  private carregarTitulos(id: number) {
    this.tituloService.getTituloComprar(id).subscribe({
      next: (data) => {
        this.liberadoComprar = true;
        this.tituloComprar = this.normalizarTitulos(data.titulos);
        this.dataSorteio = data.data;
        this.sorteioId = data.sorteioId;
        this.recarregamentosUsados++;

        this.produtos = Array.from(new Set(this.normalizarTitulos(data.titulos).map(i => i.descricao)));

        this.tabAtiva = '0';
        this.elementoObservado = undefined;
        this.botaoVisivel = false;

        queueMicrotask(() => this.reconectarObserverBotao());
      },
      error: (error) => {
        if (error.status === 422) {
          this.semSorteio = error.error;
          this.liberadoComprar = false;
        } else {
          this.message.add({
            severity: 'error',
            summary: 'Erro',
            detail: 'Erro ao recarregar títulos.'
          });
        }
      }
    });
  }

  comprar() {
    const selecionados = this.tituloComprar.filter((titulo: any) => titulo.selecionado);

    if (selecionados.length === 0) {
      this.message.add({
        severity: 'warn',
        summary: 'Atenção',
        detail: 'Selecione ao menos uma cartela para comprar.'
      });
      return;
    }else {      
      this.tituloService.criarCompra(
        this.sorteioId, 
        this.cpfComprador, 
        selecionados.map((titulo: any) => titulo.numeroTitulo),
        selecionados.map((tilulo: any) => tilulo.titulosLista)
      ).subscribe({
        next: (data) => {
          // Monitora o status do pagamento
          
          this.sseSubscription = this.pagamentoSseService
            .streamStatusPagamento(data.identificador)
            .subscribe({
              next: (status) => {
                if (status === 'COMPLETED') { // ou outro status definido pelo seu banco
                  this.pagamentoConfirmado = true;
                }
              },
              error: (err) => console.error('Erro no SSE', err)
            });

          this.visiblePix = true;
          this.dadosPagamento = data;
          this.iniciarContadorPix();
        },
        error: (error) => {
          if (error.status === 403) {
            this.message.add({
              severity: 'warn',
              summary: 'Alerta',
              detail: error.error.mensagem,
              life: 10000
            });
          }else {
            console.log(error)
            this.message.add({
              severity: 'error',
              summary: 'Erro',
              detail: 'Erro ao criar compra.'
            });
          }
        }
      });
    }
  }

  async copiarConteudo(texto: string) {
    try {
    await navigator.clipboard.writeText(texto);
    this.message.add({severity: 'info', summary: 'Informativo', detail: 'Código do PIX \ncopiado com sucesso!'});
    } catch (err) {
      console.log('Erro ao copiar: ', err);
    }
  }

  irParaConsulta(): void {
    this.finalizarPagamento();
    this.router.navigate(this.vendedorService.path('/'));
  }

  irParaResultado(): void {
    this.finalizarPagamento();
    // this.router.navigate(['/resultado']);

    window.open(this.premiacaoUrl, '_blank', 'noopener,noreferrer');
  }

  private finalizarPagamento(): void {
    this.visiblePix = false;
    this.pagamentoConfirmado = false;
    this.pararContadorPix();

    if (this.sseSubscription) {
      this.sseSubscription.unsubscribe();
    }
  }

  initForm() {
    this.myForm = new FormGroup({
      nome: new FormControl('', [Validators.required, Validators.minLength(5)]),
      cpf: new FormControl(this.documento, [Validators.required ]),
      celular: new FormControl('', Validators.required),
      uf: new FormControl('', []),
      municipio: new FormControl('', Validators.required),
      email: new FormControl('', [])
    });
  }

  getMunicipios(event: any) {
    this.loading = true;
    this.tituloService.getMunicipios(event.value).subscribe({
      next: (data) => {
        this.loading = false;
        this.municipios = data.map(m => {return {name: m, code: m}});
      }
    });
  }

  cadastrar() {
    if (this.myForm.valid) {
      const body = this.myForm.value;

      this.tituloService.salvarCliente(body).subscribe({
        next: (data) => {
          this.visible = false;
          this.nomeComprador = data.nome;

          if(data.qtdAberto > 1) {
            this.produtosModal = data.sorteios;
            this.modalProduto = true;
          }else {
            this.podeComprar = true;
            this.produtosModal = data.sorteios;
            this.produtoSelecionado = data.sorteios[0];
            this.carregarTitulos(data.sorteios[0].id);
          }
        },
        error: (data) => {
          console.log(data);
          //this.loadingSave = false;
        },
      })
    }
  }
}
