import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../../environments/environment';
import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class TituloService {

  urlApi = environment.urlApi;

  constructor(private http : HttpClient ) { }

  _criarHeader(token: string) {
    const customHeaders = new HttpHeaders({
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`, // Example: Authorization header
      'Custom-Sede': environment.sede // Custom header for sede
    });

    return {
      headers: customHeaders,
    };
  }

  _criarHeaderSede() {
    const customHeaders = new HttpHeaders({
      'Content-Type': 'application/json',
      'Custom-Sede': environment.sede // Custom header for sede
    });

    return {
      headers: customHeaders,
    };
  }

  // Consultar resultados
  getSorteios() {
    return this.http.get<any[]>(`${this.urlApi}/sorteios/${environment.sede}`, this._criarHeaderSede());
  }

  getResultados(code: any) {
    return this.http.get<any[]>(`${this.urlApi}/sorteios/ganhadores/${code.sede}/${code.sorteio}`, this._criarHeaderSede());
  }

  isExistClient(documento: string) {
    return this.http.get<any>(`${this.urlApi}/clientes/${documento}/exist`, this._criarHeaderSede());
  }

  getTituloComprar(id: number) {
    return this.http.get<any>(`${this.urlApi}/titulos/random/${id}`, this._criarHeaderSede());
  }

  getVendedor() {
    return this.http.get<any>(`${this.urlApi}/titulos/vendedor`, this._criarHeaderSede());
  }

  // Consultar Cliente e Titulos
  getClient(documento: string) {
    return this.http.post<any>(`${this.urlApi}/clientes`, {cpf : documento}, this._criarHeaderSede());
  }

  getTitulosUsuarios(token: string) {
    return this.http.get<any[]>(`${this.urlApi}/titulos/listar`, this._criarHeader(token));
  }

  getDadosPagamento(referencia: string) {
    return this.http.get<any>(`${this.urlApi}/titulos/pagamento/${referencia}/pix`, this._criarHeaderSede());
  }

  getDetalhesTitulo(token: string, sorteio: number, referencia: string, titulo: string) {
    return this.http.get<any[]>(`${this.urlApi}/titulos/detalhes/${sorteio}?referencia=${referencia}&titulo=${titulo.substring(1,titulo.length-1).replaceAll(" ", "")}`, this._criarHeader(token));
  }

  getDetalhesTituloPdf(token: string, sorteio: number, referencia: string, titulo: string): Observable<Blob> {
    return this.http.get(
      `${this.urlApi}/titulos/detalhes/${sorteio}/pdf?referencia=${referencia}&titulo=${titulo.substring(1,titulo.length-1).replaceAll(" ", "")}`, 
      {
        headers: this._criarHeader(token).headers, 
        responseType: 'blob'
      }
    );
  }

  getEstados() {
    return this.http.get<any[]>(`${this.urlApi}/enderecos/estados`)
  }

  getMunicipios(uf: string) {
    return this.http.get<any[]>(`${this.urlApi}/enderecos/${uf}/municipios`)
  }

  salvarCliente(body: any) {
    return this.http.post<any>(`${this.urlApi}/clientes/salvar`, body, this._criarHeaderSede());
  }

  verificarReferencia(referencia: string) {
    return this.http.get<any>(`${this.urlApi}/titulos/${referencia}`, this._criarHeaderSede());
  }

  criarCompra(sorteio: number, cpf: string, titulos: number[], bilhetes: string[]) {
    return this.http.post<any>(`${this.urlApi}/titulos/compras/${sorteio}/criar`, {cpf : cpf, titulos : titulos, bilhetes : bilhetes}, this._criarHeaderSede());
  }
}
